import React, { useState, useEffect } from 'react';
import { FaQrcode, FaEthereum, FaExternalLinkAlt, FaCheck } from 'react-icons/fa';
import QRCode from 'react-qr-code';
import axios from 'axios';
import './POAPMinting.css';

export interface Props {
  onClose: () => void;
  dropId?: string; // Optional drop ID for specific events
  dropName?: string; // Optional name for the drop
}

type QRStatus = 'inactive' | 'generated' | 'scanned';
type POAPStatus = 'inactive' | 'generating' | 'minted' | 'error';
type ClaimMethod = 'qr' | 'direct';

interface POAPEvent {
  id: string;
  name: string;
  description: string;
  start_date: string;
  end_date: string;
  secret?: string;
}

interface MintLink {
  id: string;
  qr_hash: string;
  claimed: boolean;
  claim_url: string;
}

interface POAPDrop {
  id: string;
  name: string;
}

export const POAPMinting: React.FC<Props> = ({ 
  onClose, 
  dropId, 
  dropName
}) => {
  const [qrStatus, setQRStatus] = useState<QRStatus>('inactive');
  const [poapStatus, setPOAPStatus] = useState<POAPStatus>('inactive');
  const [claimMethod, setClaimMethod] = useState<ClaimMethod>('qr');
  const [qrCodeData, setQRCodeData] = useState('');
  const [mintedPOAPs, setMintedPOAPs] = useState<string[]>([]);
  const [currentDrop, setCurrentDrop] = useState<POAPDrop | null>(null);
  const [availableDrops, setAvailableDrops] = useState<POAPDrop[]>([]);
  const [websocket, setWebsocket] = useState<WebSocket | null>(null);

  useEffect(() => {
    // Load available drops
    const loadAvailableDrops = async () => {
      try {
        const response = await axios.get('/api/poap/drops');
        if (response.data.success) {
          setAvailableDrops(response.data.data.drops);
        }
      } catch (error) {
        console.error('Failed to load POAP drops:', error);
      }
    };
    
    loadAvailableDrops();
  }, []);
  
  useEffect(() => {
    // Connect to websocket
    const connectWebsocket = () => {
      const ws = new WebSocket('wss://your-websocket-url');

      ws.onopen = () => {
        console.log('Websocket connected');
      };

      ws.onmessage = (event) => {
        const message = JSON.parse(event.data);
        if (message.type === 'gif') {
          // Received a GIF from the on-site team
          const gifUrl = message.data.url;
          const metadata = message.data.metadata;
          handleReceivedGif(gifUrl, metadata);
        }
      };

      ws.onclose = () => {
        console.log('Websocket disconnected');
        setWebsocket(null);
      };

      setWebsocket(ws);
    };

    connectWebsocket();

    // Cleanup on unmount
    return () => {
      if (websocket) {
        websocket.close();
      }
    };
  }, []);

  const handleReceivedGif = async (gifUrl: string, metadata: any) => {
    console.log('Received GIF:', gifUrl);
    console.log('Metadata:', metadata);

    // TODO: Integrate with POAP API to mint the POAP with the custom GIF
    // You can use the metadata (name, email, etc) to associate with the POAP
    // Once minted, you can display the minted POAP or send the link to the user
  };

  const createOrLoadPOAPEvent = async () => {
    if (!currentDrop) {
      console.error('No POAP drop selected');
      return;
    }
    
    try {
      const response = await axios.get(`/api/poap/event/${currentDrop.id}`);
      if (response.data.success) {
        const event: POAPEvent = response.data.data.event;
        console.log('Loaded POAP event:', event);
        // Generate QR code data
        const qrData = `${window.location.origin}/claim-poap?eventId=${event.id}`;
        setQRCodeData(qrData);
        setQRStatus('generated');
      }
    } catch (error) {
      console.error('Failed to load POAP event:', error);
    }
  };

  const resetState = () => {
        setQRStatus('inactive');
    setPOAPStatus('inactive');
    setQRCodeData('');
    setMintedPOAPs([]);
  };

  const handleDropChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const dropId = e.target.value;
    const drop = availableDrops.find((d) => d.id === dropId);
    setCurrentDrop(drop || null);
    resetState();
  };
  
  return (
    <div className="poap-minting-container">
      <div className="poap-header">
        <h2>POAP Minting</h2>
        <button className="close-button" onClick={onClose}>
          &times;
        </button>
      </div>
        <div className="drop-selection">
        <label htmlFor="drop-select">Select a POAP Drop:</label>
          <select 
            id="drop-select" 
          value={currentDrop?.id || ''}
            onChange={handleDropChange}
        >
          <option value="">Select a drop</option>
          {availableDrops.map((drop) => (
            <option key={drop.id} value={drop.id}>
              {drop.name}
            </option>
            ))}
          </select>
      </div>
      {currentDrop && (
        <>
      <div className="qr-container">
        {qrStatus === 'inactive' && (
          <div className="qr-placeholder">
                <button onClick={createOrLoadPOAPEvent}>
                  Generate QR Code
            </button>
              </div>
            )}
        {qrStatus === 'generated' && (
          <div className="qr-display">
                <QRCode value={qrCodeData} size={256} />
            <p>Scan this QR code to claim your POAP</p>
          </div>
        )}
        {qrStatus === 'scanned' && (
          <div className="qr-scanned">
                <FaCheck size={48} />
                <p>QR code scanned!</p>
          </div>
        )}
      </div>
      <div className="poap-status">
            {poapStatus === 'inactive' && <p>Ready to mint POAP</p>}
            {poapStatus === 'generating' && <p>Generating POAP...</p>}
        {poapStatus === 'minted' && <p>POAP minted successfully!</p>}
            {poapStatus === 'error' && (
              <p>Error minting POAP. Please try again.</p>
            )}
      </div>
      {mintedPOAPs.length > 0 && (
        <div className="minted-poaps">
          <h3>Your Minted POAPs</h3>
          <div className="poap-grid">
                {mintedPOAPs.map((poapUrl) => (
                  <div key={poapUrl} className="poap-item">
                    <img src={poapUrl} alt="Minted POAP" />
                    <a
                      href={poapUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      View POAP <FaExternalLinkAlt />
                    </a>
                  </div>
                ))}
              </div>
          </div>
          )}
        </>
      )}
    </div>
  );
}; 