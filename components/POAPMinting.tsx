import React, { useState, useEffect, useRef, useCallback } from 'react';
import { FaBroadcastTower, FaQrcode, FaCamera, FaCog } from 'react-icons/fa';
import QRCode from 'react-qr-code';
import axios from 'axios';
import './POAPMinting.css';

export interface Props {
  onClose: () => void;
}

type StreamStatus = 'inactive' | 'connecting' | 'active' | 'error';
type QRStatus = 'inactive' | 'generated' | 'scanned';
type POAPStatus = 'inactive' | 'generating' | 'minted' | 'error';

export const POAPMinting: React.FC<Props> = ({ onClose }) => {
  // Stream state
  const [streamStatus, setStreamStatus] = useState<StreamStatus>('inactive');
  const [streamUrl, setStreamUrl] = useState<string>('');
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // QR code state
  const [qrStatus, setQRStatus] = useState<QRStatus>('inactive');
  const [qrCodeUrl, setQRCodeUrl] = useState<string>('');
  const [qrData, setQrData] = useState<string>('');

  // POAP state
  const [poapStatus, setPoapStatus] = useState<POAPStatus>('inactive');
  const [poapEventId, setPoapEventId] = useState<string>('');
  const [mintLinks, setMintLinks] = useState<string[]>([]);
  const [currentMintLinkIndex, setCurrentMintLinkIndex] = useState<number>(0);
  const [mintedPOAPs, setMintedPOAPs] = useState<Array<{id: string, image: string, timestamp: Date}>>([]);
  
  // Settings state
  const [eventName, setEventName] = useState<string>('Live Stream POAP Memories');
  const [showSettings, setShowSettings] = useState<boolean>(false);
  const [captureDelay, setCaptureDelay] = useState<number>(3);
  
  // Mock stream connection (in a real implementation, this would connect to a streaming service)
  const connectToStream = useCallback(async () => {
    try {
      setStreamStatus('connecting');
      
      // In a real implementation, this would connect to RTMP, WebRTC, or other stream source
      // For demo purposes, we'll use the webcam as our "stream"
      if (videoRef.current && navigator.mediaDevices) {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true });
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        setStreamStatus('active');
      } else {
        throw new Error('Video element or media devices not available');
      }
    } catch (error) {
      console.error('Stream connection error:', error);
      setStreamStatus('error');
    }
  }, []);
  
  // Disconnect from stream
  const disconnectFromStream = useCallback(() => {
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      const tracks = stream.getTracks();
      tracks.forEach(track => track.stop());
      videoRef.current.srcObject = null;
    }
    setStreamStatus('inactive');
  }, []);
  
  // Generate QR code for scanning
  const generateQRCode = useCallback(() => {
    // In a production app, this would create a unique claim URL or fetch from POAP API
    const uniqueId = Math.random().toString(36).substring(2, 15);
    const claimUrl = `${window.location.origin}/api/poap/claim?id=${uniqueId}`;
    
    setQrData(claimUrl);
    setQRStatus('generated');
  }, []);
  
  // Capture frame from video stream
  const captureFrame = useCallback((): string | null => {
    if (!videoRef.current || !canvasRef.current || streamStatus !== 'active') {
      return null;
    }
    
    const video = videoRef.current;
    const canvas = canvasRef.current;
    
    // Set canvas dimensions to match video
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    
    // Draw current video frame to canvas
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    
    // Convert canvas to data URL (JPEG format with 0.95 quality)
    return canvas.toDataURL('image/jpeg', 0.95);
  }, [streamStatus]);
  
  // Simulate QR code scan (in real implementation, this would be triggered by user scanning QR)
  const simulateScan = useCallback(async () => {
    if (qrStatus !== 'generated' || streamStatus !== 'active' || currentMintLinkIndex >= mintLinks.length) {
      return;
    }
    
    setQRStatus('scanned');
    setPoapStatus('generating');
    
    try {
      // Capture current frame as "moment"
      const frameDataUrl = captureFrame();
      if (!frameDataUrl) {
        throw new Error('Failed to capture frame');
      }
      
      // In a real implementation, this would call your API to mint a POAP
      // For demo, we'll simulate the process with a timeout
      await new Promise(resolve => setTimeout(resolve, 2000));
      
      // Add to minted POAPs
      const newMintedPOAP = {
        id: `poap-${Date.now()}`,
        image: frameDataUrl,
        timestamp: new Date()
      };
      
      setMintedPOAPs(prev => [...prev, newMintedPOAP]);
      setPoapStatus('minted');
      
      // Use the next mint link
      setCurrentMintLinkIndex(prev => prev + 1);
      
      // Reset QR status to allow new scans
      setTimeout(() => {
        setQRStatus('inactive');
        setPoapStatus('inactive');
      }, 3000);
      
    } catch (error) {
      console.error('POAP minting error:', error);
      setPoapStatus('error');
      
      // Reset after error
      setTimeout(() => {
        setQRStatus('inactive');
        setPoapStatus('inactive');
      }, 3000);
    }
  }, [qrStatus, streamStatus, captureFrame, currentMintLinkIndex, mintLinks.length]);
  
  // Mock setup of POAP event and mint links (in real app, would call POAP API)
  const setupPOAPEvent = useCallback(async () => {
    try {
      // In a real implementation, this would create an event in POAP admin or API
      // and retrieve a set of mint links or setup claim website
      
      // For demo, we'll simulate the process with mock data
      setPoapEventId(`event-${Date.now()}`);
      
      // Generate 5 mock mint links
      const mockMintLinks = Array(5).fill(0).map((_, i) => 
        `https://poap.xyz/claim/${Math.random().toString(36).substring(2, 15)}`
      );
      
      setMintLinks(mockMintLinks);
      return true;
    } catch (error) {
      console.error('Failed to setup POAP event:', error);
      return false;
    }
  }, []);
  
  // Cleanup on unmount
  useEffect(() => {
    return () => {
      disconnectFromStream();
    };
  }, [disconnectFromStream]);
  
  // Settings panel
  const SettingsPanel = () => (
    <div className="settings-panel">
      <h3>POAP Settings</h3>
      
      <div className="settings-group">
        <label>Event Name</label>
        <input 
          type="text" 
          value={eventName} 
          onChange={(e) => setEventName(e.target.value)}
          placeholder="Event Name" 
        />
      </div>
      
      <div className="settings-group">
        <label>Capture Delay (seconds)</label>
        <input 
          type="number" 
          min="1" 
          max="10" 
          value={captureDelay} 
          onChange={(e) => setCaptureDelay(parseInt(e.target.value) || 3)}
        />
      </div>
      
      <div className="settings-group">
        <button 
          className="settings-button"
          onClick={() => setupPOAPEvent().then(() => setShowSettings(false))}
        >
          Save & Setup Event
        </button>
      </div>
    </div>
  );
  
  return (
    <div className="poap-minting-container">
      <div className="poap-header">
        <h2>Real-time POAP Minting</h2>
        <button onClick={onClose} className="close-button">×</button>
      </div>
      
      <div className="poap-content">
        <div className="stream-container">
          <div className="stream-view">
            <video 
              ref={videoRef} 
              className={`stream-video ${streamStatus === 'active' ? 'active' : ''}`} 
              muted 
              playsInline
            />
            {streamStatus !== 'active' && (
              <div className="stream-placeholder">
                <FaBroadcastTower size={40} />
                <p>{streamStatus === 'connecting' ? 'Connecting...' : 'Stream inactive'}</p>
              </div>
            )}
          </div>
          
          <div className="stream-controls">
            <button 
              className={`control-button ${streamStatus === 'active' ? 'active' : ''}`}
              onClick={streamStatus !== 'active' ? connectToStream : disconnectFromStream}
            >
              {streamStatus !== 'active' ? 'Start Stream' : 'Stop Stream'}
            </button>
            
            <button 
              className="control-button settings"
              onClick={() => setShowSettings(!showSettings)}
            >
              <FaCog /> Settings
            </button>
          </div>
        </div>
        
        <div className="qr-container">
          <div className="qr-display">
            {qrStatus === 'generated' ? (
              <div className="qr-code">
                <QRCode value={qrData} size={180} />
              </div>
            ) : (
              <div className="qr-placeholder">
                <FaQrcode size={40} />
                <p>{qrStatus === 'scanned' ? 'QR Code Scanned!' : 'Generate QR to continue'}</p>
              </div>
            )}
          </div>
          
          <div className="qr-controls">
            <button 
              className="control-button"
              onClick={generateQRCode}
              disabled={streamStatus !== 'active' || qrStatus !== 'inactive' || mintLinks.length === 0}
            >
              Generate QR Code
            </button>
            
            {/* For demo purposes - this button simulates someone scanning the QR code */}
            <button 
              className="control-button"
              onClick={simulateScan}
              disabled={qrStatus !== 'generated' || currentMintLinkIndex >= mintLinks.length}
            >
              Simulate Scan
            </button>
          </div>
        </div>
        
        <div className="poap-status">
          <h3>POAP Status</h3>
          <div className="status-display">
            <div className="status-row">
              <span className="status-label">Event ID:</span>
              <span className="status-value">{poapEventId || 'Not created'}</span>
            </div>
            <div className="status-row">
              <span className="status-label">Available Mint Links:</span>
              <span className="status-value">
                {mintLinks.length ? `${mintLinks.length - currentMintLinkIndex} / ${mintLinks.length}` : 'None'}
              </span>
            </div>
            <div className="status-row">
              <span className="status-label">Minted POAPs:</span>
              <span className="status-value">{mintedPOAPs.length}</span>
            </div>
          </div>
        </div>
        
        {mintedPOAPs.length > 0 && (
          <div className="minted-poaps">
            <h3>Minted Moments</h3>
            <div className="poap-grid">
              {mintedPOAPs.map(poap => (
                <div key={poap.id} className="poap-item">
                  <img src={poap.image} alt="POAP Moment" />
                  <div className="poap-meta">
                    <span className="poap-timestamp">
                      {poap.timestamp.toLocaleTimeString()}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
      
      {/* Hidden canvas for capturing frames */}
      <canvas ref={canvasRef} style={{ display: 'none' }} />
      
      {/* Settings overlay */}
      {showSettings && (
        <div className="settings-overlay">
          <SettingsPanel />
          <button 
            className="close-settings"
            onClick={() => setShowSettings(false)}
          >
            Close
          </button>
        </div>
      )}
    </div>
  );
}; 