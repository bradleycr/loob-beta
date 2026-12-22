import { MAX_IMAGE_BYTES, storeImage } from '../imageStorage';

describe('imageStorage', () => {
  const originalFetch = global.fetch;
  const originalJwt = process.env.PINATA_JWT;

  afterEach(() => {
    global.fetch = originalFetch;
    if (originalJwt === undefined) delete process.env.PINATA_JWT;
    else process.env.PINATA_JWT = originalJwt;
    jest.restoreAllMocks();
  });

  it('rejects unsupported types and oversized images', async () => {
    await expect(
      storeImage({ bytes: Buffer.from('x'), contentType: 'text/html', filename: 'x.html' })
    ).rejects.toThrow(/Unsupported file type/);
    await expect(
      storeImage({ bytes: Buffer.alloc(MAX_IMAGE_BYTES + 1), contentType: 'image/png', filename: 'big.png' })
    ).rejects.toThrow(/5MB/);
  });

  it('uploads to Pinata/IPFS when PINATA_JWT is set and returns a gateway URL', async () => {
    process.env.PINATA_JWT = 'test-jwt';
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ data: { cid: 'bafybeigeneratedcover', id: 'file-1' } }),
    }) as unknown as typeof fetch;

    const result = await storeImage({
      bytes: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'),
      contentType: 'image/svg+xml',
      filename: 'generated.svg',
      prefix: 'loobrary',
      allowSvg: true,
    });

    expect(global.fetch).toHaveBeenCalledWith(
      'https://uploads.pinata.cloud/v3/files',
      expect.objectContaining({
        method: 'POST',
        headers: { Authorization: 'Bearer test-jwt' },
      })
    );
    expect(result.provider).toBe('ipfs');
    expect(result.cid).toBe('bafybeigeneratedcover');
    expect(result.url).toContain('/ipfs/bafybeigeneratedcover');
  });

  it('never accepts SVG as a user upload', async () => {
    await expect(
      storeImage({
        bytes: Buffer.from('<svg/>'),
        contentType: 'image/svg+xml',
        filename: 'x.svg',
        allowSvg: false,
      })
    ).rejects.toThrow(/Unsupported file type/);
  });
});
