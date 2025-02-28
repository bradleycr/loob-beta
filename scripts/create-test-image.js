const fs = require('fs');
const path = require('path');
const { createCanvas } = require('canvas');

// Create a directory for the test image if it doesn't exist
const publicDir = path.join(__dirname, '../public');
if (!fs.existsSync(publicDir)) {
  fs.mkdirSync(publicDir);
}

// Create a canvas
const canvas = createCanvas(400, 400);
const ctx = canvas.getContext('2d');

// Fill the background
ctx.fillStyle = '#f0f0f0';
ctx.fillRect(0, 0, 400, 400);

// Draw a circle
ctx.fillStyle = '#3498db';
ctx.beginPath();
ctx.arc(200, 200, 150, 0, Math.PI * 2);
ctx.fill();

// Add text
ctx.fillStyle = '#ffffff';
ctx.font = 'bold 40px Arial';
ctx.textAlign = 'center';
ctx.textBaseline = 'middle';
ctx.fillText('POAP', 200, 180);
ctx.font = '30px Arial';
ctx.fillText('Test Image', 200, 230);

// Save the image
const buffer = canvas.toBuffer('image/png');
fs.writeFileSync(path.join(publicDir, 'test-poap-image.png'), buffer);

console.log('Test image created at public/test-poap-image.png'); 