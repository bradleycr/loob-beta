# Loob Raspberry Pi Setup Guide

## Recommended Specs (Based on AI Analysis of Code Base)

### Core Components
1. **Main Unit**
   - Raspberry Pi 5 (4GB RAM)
   - Quad-core 2.4GHz processor
   - Built-in WiFi 5 (802.11ac)

2. **Storage**
   - 128GB SSD with USB 3.0 enclosure
   - Class 10 MicroSD card (32GB+) for OS

3. **Power Supply**
   - Official Raspberry Pi USB-C Power Supply (3A)
   - Power cable with surge protection

4. **Case**
   - Case with integrated heatsinks
   - Ventilation for proper cooling

### Audio Components
1. **Microphone**
   - USB Microphone with noise cancellation
   - Minimum 16-bit/44.1kHz sampling rate

2. **Speaker**
   - USB Speaker with clear audio output
   - Built-in amplifier

### Display
1. **Primary Display**
   - Waveshare 7.5" e-Paper HAT
   - 800x480 resolution
   - 3-color display capability

2. **Setup Display** (Optional)
   - HDMI monitor for initial configuration

### Network
- Built-in WiFi 5 (802.11ac)
- Ethernet cable for stable connection

### Additional Components
- SD Card Reader
- USB Hub
- Heat Sink Paste
- GPIO Cables
- Mounting Hardware (optional)

## Installation Guide

### 1. Hardware Setup
Required Tools:
- Phillips head screwdriver
- MicroSD card reader
- USB keyboard (for initial setup)
- USB mouse (for initial setup)
- HDMI cable (for initial setup)
- Display with HDMI input (for initial setup)

### 2. Software Installation
```bash
# 1. Download and flash Raspberry Pi OS
- Download Raspberry Pi OS (64-bit) from raspberrypi.org
- Use Raspberry Pi Imager to flash to SD card
- Enable SSH during imaging

# 2. Initial Setup
- Insert SD card into Pi
- Connect HDMI display, keyboard, and mouse
- Power on the Pi
- Complete initial setup wizard
- Update system:
  sudo apt update && sudo apt upgrade -y

# 3. Install Required Software
sudo apt install -y \
  git \
  nodejs \
  npm \
  ffmpeg \
  python3 \
  python3-pip \
  build-essential \
  pm2
```

### 3. Clone and Setup Loob
```bash
# 1. Clone repository
git clone https://github.com/yourusername/loob-beta.git
cd loob-beta

# 2. Install dependencies
npm install

# 3. Setup environment variables
cp .env.example .env
# Edit .env with your API keys and configurations

# 4. Build the application
npm run build

# 5. Start with PM2
pm2 start npm --name "loob" -- start
```

### 4. Hardware Configuration

#### E-ink Display Setup
```bash
# 1. Enable SPI interface
sudo raspi-config
# Navigate to Interface Options > SPI > Enable

# 2. Install Waveshare e-Paper driver
git clone https://github.com/waveshare/e-Paper
cd e-Paper/RaspberryPi_JetsonNano/python
sudo python3 setup.py install
```

#### Audio Setup
```bash
# 1. Configure audio devices
sudo nano /etc/asound.conf
# Add configuration for your USB audio devices

# 2. Test audio
speaker-test -t wav
arecord -l  # List recording devices
```

### 5. Network Configuration
```bash
# 1. Configure WiFi
sudo raspi-config
# Navigate to Network Options > WiFi

# 2. Set static IP (optional)
sudo nano /etc/dhcpcd.conf
# Add static IP configuration
```

### 6. Auto-start Configuration
```bash
# 1. Enable PM2 startup
pm2 startup
pm2 save

# 2. Add to crontab (optional)
crontab -e
# Add: @reboot cd /path/to/loob-beta && pm2 start npm --name "loob" -- start
```

### 7. Monitoring Setup
```bash
# 1. Install monitoring tools
pm2 install pm2-logrotate
pm2 set pm2-logrotate:max_size 10M
pm2 set pm2-logrotate:retain 7

# 2. Monitor application
pm2 monit
```

### 8. Maintenance Commands
```bash
# Update application
git pull
npm install
npm run build
pm2 restart loob

# View logs
pm2 logs loob

# Check status
pm2 status

# Restart if needed
pm2 restart loob
```

### 9. Troubleshooting
```bash
# Check system resources
htop
free -m
df -h

# Check network
ping google.com
ifconfig

# Check audio
aplay -l
arecord -l

# Check display
vcgencmd get_display_power
```

### 10. Backup
```bash
# Create backup script
nano backup.sh
# Add:
#!/bin/bash
tar -czf /path/to/backup/loob-backup-$(date +%Y%m%d).tar.gz /path/to/loob-beta
```

## Technical Notes
- All heavy processing (AI, ML, 3D) offloaded to cloud services
- Local processing focuses on:
  - Basic audio I/O
  - E-ink display updates
  - Network communication
  - Data caching
- Estimated resource usage:
  - Memory: 2-3GB max
  - CPU: 30-40% average
  - Storage: 5-10GB
  - Network: ~100MB/hour

## Next.js Optimization for Raspberry Pi
```typescript
// next.config.js
module.exports = {
  // Optimize for Raspberry Pi
  experimental: {
    optimizeCss: true,
    optimizeImages: true,
    optimizeFonts: true,
  },
  // Reduce bundle size
  webpack: (config, { dev, isServer }) => {
    if (!dev && !isServer) {
      config.optimization.minimize = true;
      config.optimization.splitChunks = {
        chunks: 'all',
        minSize: 20000,
      };
    }
    return config;
  },
};
```

## Price Breakdown
- Basic Setup: $222-300
- Premium Setup: $272-350

## Support
For issues or questions, please refer to the main repository documentation or create an issue in the repository. 