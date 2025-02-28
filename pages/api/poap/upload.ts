import { NextApiRequest, NextApiResponse } from 'next';
import formidable from 'formidable';
import fs from 'fs';
import path from 'path';
import { poapService } from '@/lib/services/poapService';

export const config = {
  api: {
    bodyParser: false,
  },
};

const uploadPOAPGifs = async (req: NextApiRequest, res: NextApiResponse) => {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const form = new formidable.IncomingForm();
  form.multiples = true;
  form.uploadDir = path.join(process.cwd(), 'public', 'uploads');

  form.parse(req, async (err, fields, files) => {
    if (err) {
      console.error('Error parsing form data:', err);
      return res.status(500).json({ error: 'Failed to parse form data' });
    }

    const { eventId } = fields;

    if (!eventId) {
      return res.status(400).json({ error: 'Missing eventId field' });
    }

    const uploadedFiles = Array.isArray(files.gifs) ? files.gifs : [files.gifs];

    try {
      const mintedPOAPs = [];

      for (const file of uploadedFiles) {
        const { filepath, originalFilename } = file;

        // Read the file data
        const fileData = fs.readFileSync(filepath);

        // Upload the GIF to POAP
        const uploadResult = await poapService.uploadEventImage(fileData);

        if (uploadResult) {
          // Extract the metadata from the filename
          const [address, name, email] = originalFilename.split('.')[0].split('_');

          // Mint the POAP with the uploaded GIF
          const mintResult = await poapService.claimPOAP(eventId as string, address, uploadResult);

          if (mintResult.success) {
            mintedPOAPs.push({
              poapId: mintResult.poapId,
              address,
              name,
              email,
              gifUrl: uploadResult,
            });
          } else {
            console.error('Failed to mint POAP:', mintResult.error);
          }
        } else {
          console.error('Failed to upload GIF to POAP');
        }

        // Delete the temporary file
        fs.unlinkSync(filepath);
      }

      res.status(200).json({ success: true, data: { mintedPOAPs } });
    } catch (error) {
      console.error('Error processing POAP GIFs:', error);
      res.status(500).json({ error: 'Failed to process POAP GIFs' });
    }
  });
};

export default uploadPOAPGifs; 