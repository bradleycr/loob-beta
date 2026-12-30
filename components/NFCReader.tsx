'use client';

import React, { useState, useEffect, useRef } from "react";
import jsQR from "jsqr";
import { GearProfile } from "./GearProfile"; // Import the GearProfile component with named import
import { addLocalUnlock, saveServerUnlock } from "@/lib/map/unlocks";
import "./NFCReader.css";

// Small NFC glyph (three radiating arcs) shown inside the scan orb.
const NfcGlyph: React.FC = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <path d="M5.5 8.5a8.5 8.5 0 0 1 0 7" />
    <path d="M9 6a12 12 0 0 1 0 12" />
    <path d="M12.5 3.5a15.5 15.5 0 0 1 0 17" />
  </svg>
);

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

  // Arrived from a place card's "Scan to unlock": start on the QR side with
  // one line saying what to point the camera at.
  useEffect(() => {
    try {
      if (window.sessionStorage.getItem('loob:scan-for-unlock')) {
        window.sessionStorage.removeItem('loob:scan-for-unlock');
        setMode('qr');
        setStatusMessage('Scan the QR code at the place to unlock it.');
      }
    } catch {
      /* storage is optional */
    }
  }, []);

  // Stop any active NFC or camera scan when the view unmounts
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      abortRef.current = null;
      stopQrCamera();
    };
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
        // Scanning a place's own code is how a place unlocks on the Map: no
        // geofence, the code at the door is the proof.
        addLocalUnlock(loobricateId);
        void saveServerUnlock(loobricateId);
        setStatusMessage(`Unlocked ${loobricate.name || 'this place'} on the Map.`);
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
        setStatusMessage(null);
        setErrorMessage('Could not read this NFC tag. Move your phone closer and try again.');
      };

      await reader.scan({ signal: controller.signal });
      setStatusMessage('Hold your phone near an NFC tag…');
    } catch (error: any) {
      setIsScanning(false);
      setStatusMessage(null);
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
        setStatusMessage(null);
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
      setStatusMessage(null);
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
    <div className="nfc-reader-container scan-screen">
      <div className="scan-inner">
        <header className="scan-head">
          <h1 className="scan-title">Scan</h1>
          <p className="scan-subtitle">
            Use an NFC tag or a QR code. Both open the same Loob item or community.
          </p>
        </header>

        <div className="scan-tabs" role="tablist" aria-label="Scan type">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'nfc'}
            data-testid="scan-mode-nfc"
            onClick={() => switchMode('nfc')}
            className={`scan-tab${mode === 'nfc' ? ' is-active' : ''}`}
          >
            NFC
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'qr'}
            data-testid="scan-mode-qr"
            onClick={() => switchMode('qr')}
            className={`scan-tab${mode === 'qr' ? ' is-active' : ''}`}
          >
            QR code
          </button>
        </div>

        {mode === 'nfc' && (
          <div className="scan-stage">
            {isScanning && (
              <>
                <span className="scan-ring scan-ring--1" aria-hidden="true" />
                <span className="scan-ring scan-ring--2" aria-hidden="true" />
                <span className="scan-ring scan-ring--3" aria-hidden="true" />
              </>
            )}
            <button
              type="button"
              onClick={handleScanClick}
              className="scan-orb"
              disabled={isScanning}
              aria-label={isScanning ? 'Scanning in progress' : 'Scan NFC'}
              data-testid="nfc-scan-button"
            >
              {isScanning ? (
                <>
                  <span className="scan-orb-spinner" aria-hidden="true" />
                  <span>Scanning…</span>
                </>
              ) : (
                <>
                  <NfcGlyph />
                  <span>Scan NFC</span>
                </>
              )}
            </button>
          </div>
        )}

        {mode === 'qr' && (
          <div className="scan-qr">
            <div className="scan-qr-frame">
              <video
                ref={videoRef}
                className=""
                style={{ display: isScanning ? 'block' : 'none' }}
                playsInline
                muted
                autoPlay
              />
              {isScanning ? (
                <>
                  <div className="scan-qr-veil" aria-hidden="true" />
                  <div className="scan-qr-reticle" aria-hidden="true" />
                  <div className="scan-qr-beam" aria-hidden="true" />
                </>
              ) : (
                <div className="scan-qr-placeholder">
                  <div className="scan-qr-badge" aria-hidden="true">QR</div>
                  <p>Open the camera and hold a Loob QR code inside the frame.</p>
                </div>
              )}
            </div>

            <div className="scan-actions">
              <button
                type="button"
                onClick={handleQrScanClick}
                data-testid="qr-camera-button"
                aria-label={isScanning ? 'Stop QR scanning' : 'Scan QR code'}
                className="scan-btn scan-btn--primary"
              >
                {isScanning ? 'Stop scanning' : 'Scan QR code'}
              </button>
              <label className="scan-btn scan-btn--ghost">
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
        <div className="scan-status" role="status" aria-live="polite">
          {mode === 'nfc' && isScanning && <p className="is-active">Searching for NFC chip…</p>}
          {!isScanning && !chipFound && statusMessage === null && errorMessage === null && (
            <p>
              {mode === 'nfc'
                ? 'Tap the button and hold your phone near a Loob tag.'
                : 'Start the camera or upload a QR image.'}
            </p>
          )}
          {statusMessage && <p className="is-payload">{statusMessage}</p>}
          {errorMessage && <p className="is-error">{errorMessage}</p>}
        </div>

        {/* Item Profile Modal */}
        {showItemProfile && itemData && (
          <div className="scan-result">
            <GearProfile gear={itemData} onClose={handleCloseItemProfile} />
          </div>
        )}
      </div>
    </div>
  );
};
