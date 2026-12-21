'use client';

import React, { useState, useEffect, useRef } from "react";
import jsQR from "jsqr";
import { GearProfile } from "./GearProfile"; // Import the GearProfile component with named import

interface ScannedGear {
  id: string;
  name: string;
  description: string;
  status: string;
  history: { action: string; date: string; location: string }[];
  loobricateId: string;
  photos?: string[];
  photoUrls?: string[];
}

type ScanMode = 'nfc' | 'qr';

// Decode the payload of a single Web NFC record (text, url, mime, etc.) to a string.
const decodeRecord = (record: any): string | null => {
  try {
    const data = record?.data;
    if (typeof data === 'string') return data;
    if (data === undefined || data === null) return null;
    const decoder = new TextDecoder(record?.encoding || 'utf-8');
    if (typeof data.arrayBuffer === 'function') {
      return decoder.decode(data);
    }
    if (data instanceof ArrayBuffer || ArrayBuffer.isView(data)) {
      return decoder.decode(data as any);
    }
  } catch {
    // fall through to null: a record we cannot decode should not kill the scan
  }
  return null;
};

// Pull an entry / loobricate id out of whatever a tag or QR code carries:
// JSON ({"id": ...} or {"entryId": ...}), a URL with an id query param or
// path segment, a loob:// URI, or just a bare id string.
// NFC tags and QR codes share this exact parser so both formats lead to the same lookup.
const parseTagId = (payloads: string[]): string | null => {
  for (const raw of payloads) {
    const text = raw.trim();
    if (!text) continue;
    try {
      const json = JSON.parse(text);
      const candidate = json?.id ?? json?.entryId ?? json?.loobricateId ?? json?._id;
      if (candidate) return String(candidate);
    } catch {
      // not JSON — keep trying other formats
    }
    try {
      const url = new URL(text);
      const queryId =
        url.searchParams.get('id') ||
        url.searchParams.get('entryId') ||
        url.searchParams.get('loobricateId');
      if (queryId) return queryId;
      const lastSegment = url.pathname.split('/').filter(Boolean).pop();
      if (lastSegment) return decodeURIComponent(lastSegment);
    } catch {
      // not a URL — keep trying
    }
    if (/^[\w.-]+$/.test(text)) return text;
  }
  return null;
};

const loadImage = (url: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not load image'));
    img.src = url;
  });

export const NFCReader: React.FC = () => {
  const [mode, setMode] = useState<ScanMode>('nfc');
  const [isScanning, setIsScanning] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [chipFound, setChipFound] = useState(false);
  const [itemData, setItemData] = useState<ScannedGear | null>(null); // State for item data
  const [showItemProfile, setShowItemProfile] = useState(false); // Show/hide ItemProfile
  const abortRef = useRef<AbortController | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const qrFrameRef = useRef<number | null>(null);
  const qrCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const stopQrCamera = () => {
    if (qrFrameRef.current !== null) {
      cancelAnimationFrame(qrFrameRef.current);
      qrFrameRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  };

  // Stop any active NFC or camera scan when the view unmounts
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      abortRef.current = null;
      stopQrCamera();
    };
  }, []);

  // Add effect for mobile viewport height
  useEffect(() => {
    // Set viewport height for mobile
    const setViewportHeight = () => {
      const vh = window.innerHeight * 0.01;
      document.documentElement.style.setProperty('--vh', `${vh}px`);
    };

    // Initial call
    setViewportHeight();

    // Event listener for resize
    window.addEventListener('resize', setViewportHeight);

    // Cleanup
    return () => window.removeEventListener('resize', setViewportHeight);
  }, []);

  const clearResults = () => {
    setStatusMessage(null);
    setErrorMessage(null);
    setChipFound(false);
    setShowItemProfile(false);
    setItemData(null);
  };

  const stopActiveScan = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    stopQrCamera();
    setIsScanning(false);
  };

  const switchMode = (next: ScanMode) => {
    if (next === mode) return;
    stopActiveScan();
    clearResults();
    setMode(next);
  };

  const lookupTag = async (tagId: string) => {
    try {
      const entryResponse = await fetch(`/api/entries/${encodeURIComponent(tagId)}`);
      if (entryResponse.ok) {
        const entry = await entryResponse.json();
        setItemData({
          id: String(entry._id ?? entry.id ?? tagId),
          name: entry.title || 'Untitled item',
          description: entry.description || '',
          status: entry.status || entry.availability || 'available',
          history: Array.isArray(entry.history) ? entry.history : [],
          loobricateId: String(entry.loobricateId ?? entry.loobricate?.id ?? ''),
          photos: Array.isArray(entry.photos) ? entry.photos : undefined,
        });
        setShowItemProfile(true);
        return;
      }

      const loobricateResponse = await fetch(`/api/loobricates/${encodeURIComponent(tagId)}`);
      if (loobricateResponse.ok) {
        const loobricate = await loobricateResponse.json();
        const loobricateId = String(loobricate._id ?? loobricate.id ?? tagId);
        setItemData({
          id: loobricateId,
          name: loobricate.name || 'Unnamed Loobricate',
          description: loobricate.description || '',
          status: loobricate.type || 'community',
          history: [],
          loobricateId,
        });
        setShowItemProfile(true);
        return;
      }

      setErrorMessage(`No item or community found for tag "${tagId}".`);
    } catch (error) {
      console.error('Error looking up scanned tag:', error);
      setErrorMessage('Could not look up the scanned tag. Check your connection and try again.');
    }
  };

  const handleScanClick = async () => {
    clearResults();

    const NDEFReaderCtor =
      typeof window !== 'undefined' ? (window as any).NDEFReader : undefined;

    if (!NDEFReaderCtor) {
      setErrorMessage(
        'NFC scanning is not supported in this browser. Use Chrome on Android over HTTPS with NFC enabled, or scan a QR code instead.'
      );
      return;
    }

    try {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      const reader = new NDEFReaderCtor();
      setIsScanning(true);

      reader.onreading = async (event: any) => {
        setIsScanning(false);
        setChipFound(true);

        const payloads: string[] = [];
        for (const record of event?.message?.records || []) {
          const decoded = decodeRecord(record);
          if (decoded) payloads.push(decoded);
        }

        if (payloads.length === 0) {
          setStatusMessage('NFC tag read, but it contained no readable text.');
          return;
        }

        setStatusMessage(`Scanned: ${payloads.join(' | ')}`);
        const tagId = parseTagId(payloads);
        if (!tagId) {
          setErrorMessage('This NFC tag does not look like a Loob tag (expected an item id or link).');
          return;
        }
        await lookupTag(tagId);
      };

      reader.onreadingerror = () => {
        setIsScanning(false);
        setChipFound(false);
        setErrorMessage('Could not read this NFC tag. Move your phone closer and try again.');
      };

      await reader.scan({ signal: controller.signal });
      setStatusMessage('Hold your phone near an NFC tag…');
    } catch (error: any) {
      setIsScanning(false);
      console.error('Error starting NFC scan:', error);
      if (error?.name === 'NotAllowedError') {
        setErrorMessage('NFC permission was denied. Allow NFC access in your browser settings and try again.');
      } else if (error?.name === 'AbortError') {
        // scan was cancelled by a new click or unmount — not an error to show
      } else {
        setErrorMessage('Could not start NFC scanning. Make sure NFC is enabled and try again.');
      }
    }
  };

  const finishQrScan = async (payload: string) => {
    stopQrCamera();
    setIsScanning(false);
    setChipFound(true);
    setStatusMessage(`Scanned: ${payload}`);
    const tagId = parseTagId([payload]);
    if (!tagId) {
      setErrorMessage('This QR code does not look like a Loob tag (expected an item id or link).');
      return;
    }
    await lookupTag(tagId);
  };

  const handleQrScanClick = async () => {
    if (isScanning) {
      stopQrCamera();
      setIsScanning(false);
      setStatusMessage('QR scan stopped.');
      return;
    }

    clearResults();
    stopQrCamera();

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setErrorMessage(
        'This browser cannot open the camera for QR scanning. Upload a QR image instead.'
      );
      return;
    }

    if (typeof window !== 'undefined' && window.isSecureContext === false) {
      setErrorMessage('QR camera scanning needs HTTPS. Upload a QR image instead.');
      return;
    }

    try {
      setIsScanning(true);
      setStatusMessage('Point your camera at a Loob QR code…');

      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;

      const video = videoRef.current;
      if (!video) {
        stopQrCamera();
        setIsScanning(false);
        setErrorMessage('Could not start the camera preview. Try uploading a QR image instead.');
        return;
      }

      video.srcObject = stream;
      await video.play().catch(() => {
        // Some browsers reject play() until the element is visible; scanning still works once frames arrive.
      });

      let lastScan = 0;
      const tick = async (time: number) => {
        if (!streamRef.current || !videoRef.current) return;
        qrFrameRef.current = requestAnimationFrame(tick);
        if (time - lastScan < 160) return;
        lastScan = time;

        const activeVideo = videoRef.current;
        if (!activeVideo || activeVideo.readyState < 2 || activeVideo.videoWidth === 0) return;

        try {
          const scale = Math.min(1, 720 / Math.max(activeVideo.videoWidth, activeVideo.videoHeight));
          const width = Math.max(1, Math.round(activeVideo.videoWidth * scale));
          const height = Math.max(1, Math.round(activeVideo.videoHeight * scale));

          if (!qrCanvasRef.current) {
            qrCanvasRef.current = document.createElement('canvas');
          }
          const canvas = qrCanvasRef.current;
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (!ctx) return;

          ctx.drawImage(activeVideo, 0, 0, width, height);
          const imageData = ctx.getImageData(0, 0, width, height);
          const result = jsQR(imageData.data, imageData.width, imageData.height, {
            inversionAttempts: 'attemptBoth',
          });
          if (result?.data) {
            await finishQrScan(result.data);
          }
        } catch (error) {
          console.error('QR frame decode failed:', error);
        }
      };

      qrFrameRef.current = requestAnimationFrame(tick);
    } catch (error: any) {
      stopQrCamera();
      setIsScanning(false);
      console.error('Error starting QR scan:', error);
      if (error?.name === 'NotAllowedError') {
        setErrorMessage(
          'Camera permission was denied. Allow camera access in your browser settings, or upload a QR image instead.'
        );
      } else if (error?.name === 'NotFoundError') {
        setErrorMessage('No camera was found on this device. Upload a QR image instead.');
      } else if (error?.name === 'AbortError') {
        // scan was cancelled — not an error to show
      } else {
        setErrorMessage('Could not start the camera for QR scanning. Try uploading a QR image instead.');
      }
    }
  };

  const handleQrFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    stopQrCamera();
    setIsScanning(false);
    clearResults();
    setStatusMessage('Reading QR image…');

    let objectUrl: string | null = null;
    try {
      objectUrl = URL.createObjectURL(file);
      const img = await loadImage(objectUrl);
      const scale = Math.min(1, 1400 / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height));
      const width = Math.max(1, Math.round((img.naturalWidth || img.width) * scale));
      const height = Math.max(1, Math.round((img.naturalHeight || img.height) * scale));

      if (!qrCanvasRef.current) {
        qrCanvasRef.current = document.createElement('canvas');
      }
      const canvas = qrCanvasRef.current;
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) throw new Error('Canvas is not available');

      ctx.drawImage(img, 0, 0, width, height);
      const imageData = ctx.getImageData(0, 0, width, height);
      const result = jsQR(imageData.data, imageData.width, imageData.height, {
        inversionAttempts: 'attemptBoth',
      });

      if (!result?.data) {
        setStatusMessage(null);
        setErrorMessage('No QR code found in that image. Try a sharper or closer crop.');
        return;
      }
      await finishQrScan(result.data);
    } catch (error) {
      console.error('QR image decode failed:', error);
      setStatusMessage(null);
      setErrorMessage('Could not read that image. Try a PNG or JPG screenshot of the QR code.');
    } finally {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    }
  };

  const handleCloseItemProfile = () => {
    setShowItemProfile(false); // Close the item profile modal
  };

  return (
    <div
      className="nfc-reader-container flex flex-col items-center justify-center min-h-screen px-4 py-6 w-full max-w-screen-md mx-auto"
      style={{ minHeight: 'calc(var(--vh, 1vh) * 100)' }}
    >
      <div className="text-center mb-1">
        <h1 className="text-2xl font-semibold">Scan</h1>
        <p className="text-sm text-gray-500 mt-1">
          Use an NFC tag or a QR code — both open the same Loob item or community.
        </p>
      </div>

      <div
        className="inline-flex items-center gap-1 p-1 rounded-full border border-current/10 bg-black/5 mb-3"
        role="tablist"
        aria-label="Scan type"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'nfc'}
          data-testid="scan-mode-nfc"
          onClick={() => switchMode('nfc')}
          className={`px-4 py-1.5 rounded-full text-sm font-medium transition-all focus:outline-none focus:ring-2 focus:ring-primary/50 ${
            mode === 'nfc' ? 'bg-black/80 text-white' : 'text-gray-500 hover:text-gray-300'
          }`}
        >
          NFC
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'qr'}
          data-testid="scan-mode-qr"
          onClick={() => switchMode('qr')}
          className={`px-4 py-1.5 rounded-full text-sm font-medium transition-all focus:outline-none focus:ring-2 focus:ring-primary/50 ${
            mode === 'qr' ? 'bg-black/80 text-white' : 'text-gray-500 hover:text-gray-300'
          }`}
        >
          QR code
        </button>
      </div>

      {mode === 'nfc' && (
        <>
          {/* Scanning Animation */}
          <div className="relative flex items-center justify-center w-40 h-40 my-4">
            {/* Enhanced Pulsing Animation - Multiple rings for layered effect */}
            {isScanning && (
              <>
                <div className="absolute w-full h-full rounded-full border-2 border-primary animate-ping opacity-20" style={{ animationDuration: '1.5s' }}></div>
                <div className="absolute w-[90%] h-[90%] rounded-full border-2 border-primary animate-ping opacity-30" style={{ animationDuration: '2s' }}></div>
                <div className="absolute w-[80%] h-[80%] rounded-full border-2 border-primary animate-ping opacity-40" style={{ animationDuration: '2.5s' }}></div>
              </>
            )}
            {/* Main Button with App Theme Gradient */}
            <div className="relative z-10 w-28 h-28 rounded-full bg-gradient-to-r from-primary to-secondary flex items-center justify-center shadow-lg">
              <button
                onClick={handleScanClick}
                className="inline-flex items-center justify-center px-4 py-2 rounded-full font-medium transition-all focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary/50 disabled:opacity-50 disabled:cursor-not-allowed bg-black/80 text-white hover:bg-black/90 text-sm"
                disabled={isScanning}
                aria-label={isScanning ? "Scanning in progress" : "Scan NFC"}
              >
                {isScanning ? "Scanning..." : "Scan NFC"}
              </button>
            </div>
          </div>
        </>
      )}

      {mode === 'qr' && (
        <div className="w-full max-w-sm my-4 flex flex-col items-center gap-3">
          <div className="relative w-full aspect-square max-h-[46vh] sm:max-h-[340px] rounded-3xl overflow-hidden border border-white/10 bg-black/80 flex items-center justify-center">
            <video
              ref={videoRef}
              className={`w-full h-full object-cover ${isScanning ? '' : 'hidden'}`}
              playsInline
              muted
              autoPlay
            />
            {isScanning ? (
              <>
                <div className="pointer-events-none absolute inset-0 bg-black/10" aria-hidden="true" />
                <div className="pointer-events-none absolute inset-6 rounded-2xl border-2 border-primary/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.28)]" aria-hidden="true" />
                <div className="pointer-events-none absolute left-1/2 top-1/2 h-[2px] w-2/3 -translate-x-1/2 -translate-y-1/2 animate-pulse bg-primary/80" aria-hidden="true" />
              </>
            ) : (
              <div className="text-center px-6 text-gray-300">
                <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-2xl border-2 border-dashed border-primary/60 text-primary text-2xl font-semibold">
                  QR
                </div>
                <p className="text-sm">Open the camera and hold a Loob QR code inside the frame.</p>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={handleQrScanClick}
              data-testid="qr-camera-button"
              aria-label={isScanning ? 'Stop QR scanning' : 'Scan QR code'}
              className="inline-flex items-center justify-center px-5 py-2.5 rounded-full font-medium transition-all focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary/50 bg-black/80 text-white hover:bg-black/90 text-sm"
            >
              {isScanning ? 'Stop scanning' : 'Scan QR code'}
            </button>
            <label className="inline-flex items-center justify-center px-5 py-2.5 rounded-full font-medium transition-all cursor-pointer border border-current/20 text-sm hover:bg-black/5 focus-within:ring-2 focus-within:ring-primary/50">
              Upload QR image
              <input
                type="file"
                accept="image/*"
                onChange={handleQrFile}
                data-testid="qr-file-input"
                aria-label="Upload a QR code image"
                className="sr-only"
              />
            </label>
          </div>
        </div>
      )}

      {/* Status Message */}
      <div className="mt-4 text-center w-full max-w-xs px-2 space-y-2">
        {mode === 'nfc' && isScanning && <p className="text-primary font-medium">Searching for NFC chip...</p>}
        {!isScanning && !chipFound && statusMessage === null && errorMessage === null && (
          <p className="text-gray-500">
            {mode === 'nfc' ? 'Click the button to start scanning.' : 'Start the camera or upload a QR image.'}
          </p>
        )}
        {statusMessage && <p className="text-gray-400 text-sm break-words">{statusMessage}</p>}
        {errorMessage && <p className="text-red-500 text-sm break-words">{errorMessage}</p>}
      </div>

      {/* Item Profile Modal */}
      {showItemProfile && itemData && (
        <div className="w-full max-w-md">
          <GearProfile gear={itemData} onClose={handleCloseItemProfile} />
        </div>
      )}
    </div>
  );
};
