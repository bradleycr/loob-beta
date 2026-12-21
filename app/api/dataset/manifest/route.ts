import { NextResponse } from 'next/server';
import { promises as fs } from 'fs';
import path from 'path';

async function listDir(dir: string, ext: string): Promise<string[]> {
  try {
    const entries = await fs.readdir(dir);
    return entries.filter((f) => f.endsWith(ext)).sort();
  } catch {
    return [];
  }
}

export async function GET() {
  const datasetDir = path.join(process.cwd(), 'public', 'dataset');
  const manifestPath = path.join(datasetDir, 'manifest.json');

  try {
    const manifestContent = await fs.readFile(manifestPath, 'utf-8');
    return NextResponse.json(JSON.parse(manifestContent));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      console.error('Error loading manifest:', error);
      return NextResponse.json({ error: 'Failed to load manifest' }, { status: 500 });
    }
  }

  // No manifest.json was committed with the dataset, so build one from what is on disk.
  const [images, labels] = await Promise.all([
    listDir(path.join(datasetDir, 'images'), '.jpg'),
    listDir(path.join(datasetDir, 'labels'), '.txt'),
  ]);

  return NextResponse.json({
    generated: true,
    generatedAt: new Date().toISOString(),
    counts: { images: images.length, labels: labels.length },
    images,
    labels,
  });
} 