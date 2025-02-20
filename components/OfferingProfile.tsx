'use client';

import React, { useState, useEffect } from 'react';
import './OfferingProfile.css';
import VibeEntity from './VibeEntity';
import { supabase } from '../lib/supabase/client';
import {
  Box,
  Modal,
  Typography,
  Accordion,
  AccordionSummary,
  AccordionDetails,
  IconButton,
  Card,
  CardContent,
  Chip,
  Stack,
  Alert,
  Button,
  CircularProgress,
} from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import CloseIcon from '@mui/icons-material/Close';
import LocationOnIcon from '@mui/icons-material/LocationOn';
import EmailIcon from '@mui/icons-material/Email';
import PhoneIcon from '@mui/icons-material/Phone';
import PersonIcon from '@mui/icons-material/Person';
import NfcIcon from '@mui/icons-material/Nfc';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import TelegramIcon from '@mui/icons-material/Telegram';
import ArrowBackIosIcon from '@mui/icons-material/ArrowBackIos';
import ArrowForwardIosIcon from '@mui/icons-material/ArrowForwardIos';

interface Offering {
  _id: string;
  title: string;
  description: string;
  offeringType: 'venue' | 'gear' | 'talent';
  location?: string;
  pseudonym?: string;
  email?: string;
  phone?: string;
  tags?: string[];
  loobricates?: string[];
  dataType?: string;
  createdAt: string;
  status?: 'available' | 'checked_out' | 'maintenance' | 'reserved';
  lastCheckedOut?: string;
  lastCheckedIn?: string;
  currentHolder?: string;
  photos?: string[]; // Storage paths
  photoUrls?: string[]; // Public URLs
  [key: string]: any;
}

interface OfferingProfileProps {
  offering: Offering;
  onClose: () => void;
}

const OfferingProfile: React.FC<OfferingProfileProps> = ({ offering, onClose }) => {
  const [selectedPhotoIndex, setSelectedPhotoIndex] = useState(0);
  const [showContactInfo, setShowContactInfo] = useState(false);
  const [imageUrls, setImageUrls] = useState<string[]>([]);
  const [isLoadingImages, setIsLoadingImages] = useState(true);

  useEffect(() => {
    const loadImages = async () => {
      // If no photos, exit early
      if ((!offering.photos || offering.photos.length === 0) && (!offering.photoUrls || offering.photoUrls.length === 0)) {
        setIsLoadingImages(false);
        return;
      }

      try {
        // If we have photoUrls, use them directly
        if (offering.photoUrls && offering.photoUrls.length > 0) {
          setImageUrls(offering.photoUrls);
          setIsLoadingImages(false);
          return;
        }

        // Otherwise, get signed URLs for the storage paths
        const urls = await Promise.all(
          (offering.photos || []).map(async (photoPath) => {
            try {
              // If it's already a full URL, use it directly
              if (photoPath.startsWith('http')) {
                return photoPath;
              }

              // Otherwise, get a signed URL from Supabase
              const { data: { signedUrl }, error } = await supabase
                .storage
                .from('entry-photos')
                .createSignedUrl(photoPath, 3600); // 1 hour expiry

              if (error || !signedUrl) {
                console.error('Error getting signed URL:', error);
                return null;
              }

              return signedUrl;
            } catch (error) {
              console.error('Error processing photo URL:', error);
              return null;
            }
          })
        );

        // Filter out any null values and set the URLs
        setImageUrls(urls.filter((url): url is string => url !== null));
      } catch (error) {
        console.error('Error loading images:', error);
      } finally {
        setIsLoadingImages(false);
      }
    };

    loadImages();
  }, [offering.photos, offering.photoUrls]);

  const getStatusInfo = (status?: string) => {
    switch (status) {
      case 'available':
        return { color: '#4caf50', text: 'Available', severity: 'success' as const };
      case 'checked_out':
        return { color: '#ff9800', text: 'Checked Out', severity: 'warning' as const };
      case 'maintenance':
        return { color: '#f44336', text: 'Under Maintenance', severity: 'error' as const };
      case 'reserved':
        return { color: '#2196f3', text: 'Reserved', severity: 'info' as const };
      default:
        return { color: '#757575', text: 'Status Unknown', severity: 'info' as const };
    }
  };

  const statusInfo = getStatusInfo(offering.status);

  return (
    <Modal
      open={true}
      onClose={onClose}
      aria-labelledby="offering-profile-modal"
      sx={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        backdropFilter: 'blur(4px)',
        '& .MuiBackdrop-root': {
          backgroundColor: 'rgba(0, 0, 0, 0.8)',
        }
      }}
    >
      <Box sx={{ outline: 'none', width: '100%', maxWidth: 800, maxHeight: '90vh', m: 2 }}>
        <Card sx={{ 
          backgroundColor: 'var(--background-secondary, #232323)',
          color: 'var(--text-primary, #ffffff)',
          width: '100%',
          maxHeight: '90vh',
          overflow: 'auto',
          borderRadius: 2,
          boxShadow: 'var(--shadow-primary)',
          '& .MuiCardContent-root': {
            padding: 3
          }
        }}>
          <IconButton
            onClick={onClose}
            sx={{
              position: 'absolute',
              right: 8,
              top: 8,
              color: 'var(--text-secondary, #a6aaae)',
              zIndex: 10,
              '&:hover': {
                color: 'var(--text-primary, #ffffff)',
                backgroundColor: 'rgba(255, 255, 255, 0.1)'
              }
            }}
          >
            <CloseIcon />
          </IconButton>

          <CardContent>
            {/* Image Gallery */}
            {isLoadingImages ? (
              <Box 
                sx={{ 
                  height: 400, 
                  display: 'flex', 
                  alignItems: 'center', 
                  justifyContent: 'center',
                  backgroundColor: 'var(--background-soft, #1e1e1e)',
                  borderRadius: 2,
                  mb: 4
                }}
              >
                <CircularProgress />
              </Box>
            ) : imageUrls.length > 0 ? (
              <Box sx={{ position: 'relative', mb: 4, borderRadius: 2, overflow: 'hidden' }}>
                <Box sx={{ 
                  position: 'relative',
                  height: 400,
                  backgroundColor: 'var(--background-soft, #1e1e1e)',
                }}>
                  <img
                    src={imageUrls[selectedPhotoIndex]}
                    alt={offering.title}
                    style={{
                      width: '100%',
                      height: '100%',
                      objectFit: 'contain',
                    }}
                  />
                  {imageUrls.length > 1 && (
                    <>
                      <IconButton
                        onClick={() => setSelectedPhotoIndex(prev => 
                          prev === 0 ? imageUrls.length - 1 : prev - 1
                        )}
                        sx={{
                          position: 'absolute',
                          left: 8,
                          top: '50%',
                          transform: 'translateY(-50%)',
                          backgroundColor: 'rgba(0, 0, 0, 0.5)',
                          '&:hover': { backgroundColor: 'rgba(0, 0, 0, 0.7)' }
                        }}
                      >
                        <ArrowBackIosIcon />
                      </IconButton>
                      <IconButton
                        onClick={() => setSelectedPhotoIndex(prev => 
                          prev === imageUrls.length - 1 ? 0 : prev + 1
                        )}
                        sx={{
                          position: 'absolute',
                          right: 8,
                          top: '50%',
                          transform: 'translateY(-50%)',
                          backgroundColor: 'rgba(0, 0, 0, 0.5)',
                          '&:hover': { backgroundColor: 'rgba(0, 0, 0, 0.7)' }
                        }}
                      >
                        <ArrowForwardIosIcon />
                      </IconButton>
                    </>
                  )}
                </Box>
                {imageUrls.length > 1 && (
                  <Stack
                    direction="row"
                    spacing={1}
                    sx={{
                      mt: 1,
                      px: 1,
                      overflowX: 'auto',
                      '&::-webkit-scrollbar': { height: 6 },
                      '&::-webkit-scrollbar-thumb': { backgroundColor: 'rgba(255, 255, 255, 0.2)', borderRadius: 3 }
                    }}
                  >
                    {imageUrls.map((url, index) => (
                      <Box
                        key={index}
                        onClick={() => setSelectedPhotoIndex(index)}
                        sx={{
                          width: 80,
                          height: 80,
                          flexShrink: 0,
                          cursor: 'pointer',
                          borderRadius: 1,
                          overflow: 'hidden',
                          opacity: selectedPhotoIndex === index ? 1 : 0.6,
                          transition: 'opacity 0.2s',
                          '&:hover': { opacity: 1 }
                        }}
                      >
                        <img
                          src={url}
                          alt={`${offering.title} - ${index + 1}`}
                          style={{
                            width: '100%',
                            height: '100%',
                            objectFit: 'cover',
                          }}
                        />
                      </Box>
                    ))}
                  </Stack>
                )}
              </Box>
            ) : null}

            {/* Header Section */}
            <Typography variant="h4" component="h2" gutterBottom sx={{ color: 'var(--text-primary, #ffffff)', fontWeight: 600, mb: 2 }}>
              {offering.title}
            </Typography>
            
            <Stack direction="row" spacing={1} sx={{ mb: 2 }}>
              <Chip 
                label={offering.offeringType.toUpperCase()} 
                color="primary" 
                sx={{ 
                  background: 'var(--gradient-primary)',
                  color: 'var(--text-primary, #ffffff)',
                  fontWeight: 500
                }}
              />
              <Chip 
                icon={<NfcIcon />}
                label={statusInfo.text}
                sx={{ 
                  backgroundColor: `${statusInfo.color}20`,
                  color: statusInfo.color,
                  fontWeight: 500,
                  '& .MuiChip-icon': {
                    color: statusInfo.color
                  }
                }}
              />
            </Stack>

            {/* Library Status Alert */}
            <Alert 
              severity={statusInfo.severity}
              sx={{ 
                mb: 2,
                backgroundColor: `${statusInfo.color}10`,
                color: statusInfo.color,
                border: `1px solid ${statusInfo.color}30`,
                '& .MuiAlert-icon': {
                  color: statusInfo.color
                }
              }}
            >
              {offering.status === 'checked_out' && offering.currentHolder ? 
                `Currently checked out to: ${offering.currentHolder}` :
                statusInfo.text}
              {offering.lastCheckedIn && offering.status === 'available' && 
                ` - Last returned: ${new Date(offering.lastCheckedIn).toLocaleDateString()}`}
            </Alert>

            {/* Visual Section */}
            <Box className="visualization-section" sx={{ my: 3 }}>
              <VibeEntity 
                entityId={offering._id}
                className="offering-vibe-entity"
                onStateUpdate={async (state) => {
                  try {
                    await fetch('/api/vibe_entities', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ id: offering._id, state })
                    });
                  } catch (error) {
                    console.error('Failed to update vibe state:', error);
                  }
                }}
              />
            </Box>

            {/* Description */}
            <Typography variant="body1" paragraph sx={{ color: 'var(--text-secondary, #a6aaae)', mb: 3 }}>
              {offering.description}
            </Typography>

            {/* Dynamic Accordion Sections */}
            <Stack spacing={1}>
              {/* Contact Information */}
              <Accordion 
                defaultExpanded
                sx={{ 
                  backgroundColor: 'var(--background-soft, #1e1e1e)',
                  color: 'var(--text-primary, #ffffff)',
                  '&:before': { display: 'none' },
                  '& .MuiAccordionSummary-root': {
                    borderBottom: '1px solid var(--border-primary, #3a3a3a)'
                  }
                }}
              >
                <AccordionSummary 
                  expandIcon={<ExpandMoreIcon sx={{ color: 'var(--text-secondary, #a6aaae)' }} />}
                  sx={{
                    '& .MuiAccordionSummary-content': {
                      color: 'var(--text-primary, #ffffff)'
                    }
                  }}
                >
                  <Typography sx={{ fontWeight: 500 }}>Contact Information</Typography>
                </AccordionSummary>
                <AccordionDetails sx={{ p: 2 }}>
                  <Stack spacing={1}>
                    {offering.pseudonym && (
                      <Stack direction="row" spacing={1} alignItems="center">
                        <PersonIcon sx={{ color: 'var(--text-secondary, #a6aaae)' }} />
                        <Typography sx={{ color: 'var(--text-secondary, #a6aaae)' }}>
                          {offering.pseudonym}
                        </Typography>
                      </Stack>
                    )}
                    {offering.email && (
                      <Stack direction="row" spacing={1} alignItems="center">
                        <EmailIcon sx={{ color: 'var(--text-secondary, #a6aaae)' }} />
                        <Typography 
                          component="a" 
                          href={`mailto:${offering.email}`}
                          sx={{ 
                            color: 'var(--text-secondary, #a6aaae)',
                            textDecoration: 'none',
                            '&:hover': {
                              textDecoration: 'underline'
                            }
                          }}
                        >
                          {offering.email}
                        </Typography>
                      </Stack>
                    )}
                    {offering.phone && (
                      <Stack direction="row" spacing={1} alignItems="center">
                        <Stack direction="row" spacing={1}>
                          <IconButton
                            size="small"
                            href={`tel:${offering.phone}`}
                            sx={{ color: 'var(--text-secondary, #a6aaae)' }}
                          >
                            <PhoneIcon />
                          </IconButton>
                          <IconButton
                            size="small"
                            href={`https://wa.me/${offering.phone.replace(/[^0-9]/g, '')}`}
                            target="_blank"
                            sx={{ color: '#25D366' }}
                          >
                            <WhatsAppIcon />
                          </IconButton>
                          <IconButton
                            size="small"
                            href={`https://t.me/${offering.phone}`}
                            target="_blank"
                            sx={{ color: '#0088cc' }}
                          >
                            <TelegramIcon />
                          </IconButton>
                        </Stack>
                        <Typography sx={{ color: 'var(--text-secondary, #a6aaae)' }}>
                          {offering.phone}
                        </Typography>
                      </Stack>
                    )}
                  </Stack>
                </AccordionDetails>
              </Accordion>

              {/* Location */}
              {offering.location && (
                <Accordion 
                  sx={{ 
                    backgroundColor: 'var(--background-soft, #1e1e1e)',
                    color: 'var(--text-primary, #ffffff)',
                    '&:before': { display: 'none' },
                    '& .MuiAccordionSummary-root': {
                      borderBottom: '1px solid var(--border-primary, #3a3a3a)'
                    }
                  }}
                >
                  <AccordionSummary 
                    expandIcon={<ExpandMoreIcon sx={{ color: 'var(--text-secondary, #a6aaae)' }} />}
                    sx={{
                      '& .MuiAccordionSummary-content': {
                        color: 'var(--text-primary, #ffffff)'
                      }
                    }}
                  >
                    <Stack direction="row" spacing={1} alignItems="center">
                      <LocationOnIcon sx={{ color: 'var(--text-secondary, #a6aaae)' }} />
                      <Typography sx={{ fontWeight: 500 }}>Location</Typography>
                    </Stack>
                  </AccordionSummary>
                  <AccordionDetails sx={{ p: 2 }}>
                    <Typography sx={{ color: 'var(--text-secondary, #a6aaae)' }}>
                      {offering.location}
                    </Typography>
                  </AccordionDetails>
                </Accordion>
              )}

              {/* Tags */}
              {offering.tags && offering.tags.length > 0 && (
                <Accordion 
                  sx={{ 
                    backgroundColor: 'var(--background-soft, #1e1e1e)',
                    color: 'var(--text-primary, #ffffff)',
                    '&:before': { display: 'none' },
                    '& .MuiAccordionSummary-root': {
                      borderBottom: '1px solid var(--border-primary, #3a3a3a)'
                    }
                  }}
                >
                  <AccordionSummary 
                    expandIcon={<ExpandMoreIcon sx={{ color: 'var(--text-secondary, #a6aaae)' }} />}
                    sx={{
                      '& .MuiAccordionSummary-content': {
                        color: 'var(--text-primary, #ffffff)'
                      }
                    }}
                  >
                    <Typography sx={{ fontWeight: 500 }}>Tags</Typography>
                  </AccordionSummary>
                  <AccordionDetails sx={{ p: 2 }}>
                    <Stack direction="row" spacing={1} flexWrap="wrap" gap={1}>
                      {offering.tags.map((tag, index) => (
                        <Chip 
                          key={index} 
                          label={tag} 
                          variant="outlined" 
                          sx={{ 
                            color: 'var(--text-secondary, #a6aaae)',
                            borderColor: 'var(--border-primary, #3a3a3a)'
                          }}
                        />
                      ))}
                    </Stack>
                  </AccordionDetails>
                </Accordion>
              )}

              {/* Library Details */}
              <Accordion 
                defaultExpanded
                sx={{ 
                  backgroundColor: 'var(--background-soft, #1e1e1e)',
                  color: 'var(--text-primary, #ffffff)',
                  '&:before': { display: 'none' },
                  '& .MuiAccordionSummary-root': {
                    borderBottom: '1px solid var(--border-primary, #3a3a3a)'
                  }
                }}
              >
                <AccordionSummary 
                  expandIcon={<ExpandMoreIcon sx={{ color: 'var(--text-secondary, #a6aaae)' }} />}
                  sx={{
                    '& .MuiAccordionSummary-content': {
                      color: 'var(--text-primary, #ffffff)'
                    }
                  }}
                >
                  <Typography sx={{ fontWeight: 500 }}>Library Details</Typography>
                </AccordionSummary>
                <AccordionDetails sx={{ p: 2 }}>
                  <Stack spacing={1}>
                    <Typography sx={{ color: 'var(--text-secondary, #a6aaae)' }}>
                      Added to Loobrary: {new Date(offering.createdAt).toLocaleDateString()}
                    </Typography>
                    {offering.lastCheckedOut && (
                      <Typography sx={{ color: 'var(--text-secondary, #a6aaae)' }}>
                        Last Checked Out: {new Date(offering.lastCheckedOut).toLocaleDateString()}
                      </Typography>
                    )}
                    {offering.lastCheckedIn && (
                      <Typography sx={{ color: 'var(--text-secondary, #a6aaae)' }}>
                        Last Returned: {new Date(offering.lastCheckedIn).toLocaleDateString()}
                      </Typography>
                    )}
                  </Stack>
                </AccordionDetails>
              </Accordion>
            </Stack>
          </CardContent>
        </Card>
      </Box>
    </Modal>
  );
};

export default OfferingProfile;
