'use client';

import React from 'react';
import './OfferingProfile.css';
import { 
  Close, 
  LocationOn, 
  Email, 
  Phone, 
  WhatsApp, 
  Telegram,
  Image as ImageIcon
} from '@mui/icons-material';
import { useModal } from './ModalContext';
import { Offering } from '../types/offering';
import { 
  Box, 
  Typography, 
  Chip, 
  Card, 
  CardContent, 
  CardMedia, 
  IconButton, 
  Grid, 
  Divider, 
  List, 
  ListItem, 
  ListItemIcon, 
  ListItemText,
  styled
} from '@mui/material';

// Re-export the Offering type for backward compatibility
export type { Offering } from '../types/offering';

// Styled components for better React Native portability
const ModalOverlay = styled(Box)(({ theme }) => ({
  position: 'fixed',
  top: 0,
  left: 0,
  right: 0,
  bottom: 0,
  backgroundColor: 'rgba(0, 0, 0, 0.7)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  zIndex: 1000,
  padding: theme.spacing(2),
}));

const ModalCard = styled(Card)(({ theme }) => ({
  width: '100%',
  maxWidth: 900,
  maxHeight: '90vh',
  overflow: 'auto',
  borderRadius: theme.spacing(1),
  boxShadow: theme.shadows[10],
}));

const ModalHeader = styled(Box)(({ theme }) => ({
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  padding: theme.spacing(2, 3),
  borderBottom: `1px solid ${theme.palette.divider}`,
}));

const ImageContainer = styled(Box)(({ theme }) => ({
  height: 300,
  position: 'relative',
  backgroundColor: theme.palette.grey[100],
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  [theme.breakpoints.down('sm')]: {
    height: 200,
  },
}));

const NoImagePlaceholder = styled(Box)(({ theme }) => ({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  color: theme.palette.grey[500],
  height: '100%',
  width: '100%',
}));

const TagsContainer = styled(Box)(({ theme }) => ({
  display: 'flex',
  flexWrap: 'wrap',
  gap: theme.spacing(1),
  marginBottom: theme.spacing(2),
}));

interface OfferingProfileProps {
  offering: Offering;
  onClose: () => void;
}

export const OfferingProfile: React.FC<OfferingProfileProps> = ({ offering, onClose }) => {
  const { isOfferingModalOpen, setIsOfferingModalOpen } = useModal();

  const handleClose = () => {
    setIsOfferingModalOpen(false);
    onClose();
  };

  return (
    <ModalOverlay 
      onClick={handleClose}
      data-testid="offeringprofile"
      role="dialog"
      aria-labelledby="offering-title"
      className={isOfferingModalOpen ? 'visible' : ''}
    >
      <ModalCard onClick={e => e.stopPropagation()}>
        <ModalHeader>
          <Typography variant="h5" component="h1" fontWeight="bold">
            {offering.title}
          </Typography>
          <IconButton onClick={handleClose} aria-label="close">
            <Close />
          </IconButton>
        </ModalHeader>

        <ImageContainer>
          {offering.images.length > 0 ? (
            <CardMedia
              component="img"
              image={offering.images[0]}
              alt={offering.title}
              sx={{ height: '100%', objectFit: 'contain' }}
            />
          ) : (
            <NoImagePlaceholder>
              <ImageIcon sx={{ fontSize: 60 }} />
              <Typography variant="body2" mt={1}>
                No images available
              </Typography>
            </NoImagePlaceholder>
          )}
        </ImageContainer>

        <CardContent>
          <Grid container spacing={3}>
            <Grid item xs={12}>
              <TagsContainer>
                <Chip 
                  label={offering.offeringType.toUpperCase()} 
                  color="primary" 
                  variant="filled" 
                />
                {offering.status && (
                  <Chip
                    label={offering.status.charAt(0).toUpperCase() + offering.status.slice(1)}
                    color={offering.status === 'available' ? 'success' : 'warning'}
                  />
                )}
                {offering.tags?.map((tag, index) => (
                  <Chip key={index} label={tag} variant="outlined" />
                ))}
              </TagsContainer>
              
              <Typography variant="body1" paragraph>
                {offering.description}
              </Typography>
            </Grid>

            <Grid item xs={12} md={6}>
              {offering.location && (
                <>
                  <Typography variant="h6" gutterBottom>
                    Location
                  </Typography>
                  <List disablePadding>
                    <ListItem disablePadding>
                      <ListItemIcon sx={{ minWidth: 40 }}>
                        <LocationOn />
                      </ListItemIcon>
                      <ListItemText>
                        {typeof offering.location === 'string' 
                          ? offering.location 
                          : offering.location.address}
                      </ListItemText>
                    </ListItem>
                  </List>
                  <Divider sx={{ my: 2 }} />
                </>
              )}
            </Grid>

            <Grid item xs={12} md={6}>
              {(offering.email || offering.phone || offering.contact) && (
                <>
                  <Typography variant="h6" gutterBottom>
                    Contact Information
                  </Typography>
                  <List disablePadding>
                    {offering.email && (
                      <ListItem disablePadding>
                        <ListItemIcon sx={{ minWidth: 40 }}>
                          <Email />
                        </ListItemIcon>
                        <ListItemText>
                          <a href={`mailto:${offering.email}`} style={{ textDecoration: 'none', color: 'inherit' }}>
                            {offering.email}
                          </a>
                        </ListItemText>
                      </ListItem>
                    )}
                    
                    {offering.phone && (
                      <ListItem disablePadding>
                        <ListItemIcon sx={{ minWidth: 40 }}>
                          <Phone />
                        </ListItemIcon>
                        <ListItemText>
                          {offering.phone}
                        </ListItemText>
                      </ListItem>
                    )}
                    
                    {offering.contact?.whatsapp && (
                      <ListItem disablePadding>
                        <ListItemIcon sx={{ minWidth: 40 }}>
                          <WhatsApp />
                        </ListItemIcon>
                        <ListItemText>
                          <a 
                            href={`https://wa.me/${offering.contact.whatsapp}`} 
                            target="_blank" 
                            rel="noopener noreferrer"
                            style={{ textDecoration: 'none', color: 'inherit' }}
                          >
                            WhatsApp
                          </a>
                        </ListItemText>
                      </ListItem>
                    )}
                    
                    {offering.contact?.telegram && (
                      <ListItem disablePadding>
                        <ListItemIcon sx={{ minWidth: 40 }}>
                          <Telegram />
                        </ListItemIcon>
                        <ListItemText>
                          <a 
                            href={`https://t.me/${offering.contact.telegram}`} 
                            target="_blank" 
                            rel="noopener noreferrer"
                            style={{ textDecoration: 'none', color: 'inherit' }}
                          >
                            Telegram
                          </a>
                        </ListItemText>
                      </ListItem>
                    )}
                  </List>
                </>
              )}
            </Grid>
            
            <Grid item xs={12}>
              <Typography variant="body2" color="text.secondary" mt={2}>
                Created: {new Date(offering.createdAt).toLocaleDateString()}
              </Typography>
            </Grid>
          </Grid>
        </CardContent>
      </ModalCard>
    </ModalOverlay>
  );
};

