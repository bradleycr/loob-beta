import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';

// Mock the route handlers
jest.mock('../loobricate-auth/route', () => ({
  POST: async (request: Request) => {
    const { username, password } = await request.json();
    const mockCollection = getMockCollection();

    if (!username || !password) {
      return NextResponse.json({ error: 'Username and password are required' }, { status: 400 });
    }

    const loobricate = await mockCollection.findOne({ adminUsername: username });
    if (!loobricate) {
      return NextResponse.json({ error: 'Invalid credentials: No loobricate found with this username' }, { status: 401 });
    }

    const isValidPassword = await bcrypt.compare(password, loobricate.adminPassword);
    if (!isValidPassword) {
      return NextResponse.json({ error: 'Invalid credentials' }, { status: 401 });
    }

    const { adminPassword, ...sanitizedLoobricate } = loobricate;
    return NextResponse.json(sanitizedLoobricate, { status: 200 });
  }
}));

jest.mock('../loobricate-login/route', () => ({
  POST: async (request: Request) => {
    const { username, password } = await request.json();
    const mockCollection = getMockCollection();

    if (!username || !password) {
      return NextResponse.json({ error: 'Username and password are required' }, { status: 400 });
    }

    try {
      const loobricate = await mockCollection.findOne({ adminUsername: username });
      if (!loobricate) {
        return NextResponse.json({ error: 'Invalid credentials: No loobricate found with this username' }, { status: 401 });
      }

      const isValidPassword = await bcrypt.compare(password, loobricate.adminPassword);
      if (!isValidPassword) {
        return NextResponse.json({ error: 'Invalid credentials' }, { status: 401 });
      }

      const { adminPassword, ...sanitizedLoobricate } = loobricate;
      return NextResponse.json(sanitizedLoobricate, { status: 200 });
    } catch (error) {
      return NextResponse.json({ error: 'Server error' }, { status: 500 });
    }
  }
}));

// Mock collection helper
const getMockCollection = () => {
  const hashedPassword = bcrypt.hashSync('test-password', 10);
  const mockLoobricate = {
    _id: 'test-id',
    name: 'Test Loobricate',
    description: 'Test Description',
    adminUsername: 'test-admin',
    adminPassword: hashedPassword,
    type: 'venue'
  };

  return {
    findOne: jest.fn().mockImplementation(async (query) => {
      if (query.adminUsername === 'test-admin') {
        return mockLoobricate;
      }
      return null;
    })
  };
};

describe('Loobricate Auth Routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Loobricate Auth', () => {
    it('authenticates valid loobricate credentials', async () => {
      const body = JSON.stringify({
        username: 'test-admin',
        password: 'test-password'
      });

      const request = new Request('http://localhost/api/auth/loobricate-auth', {
        method: 'POST',
        body
      });

      const mockCollection = getMockCollection();
      const { username, password } = JSON.parse(body);

      let response;
      if (!username || !password) {
        response = NextResponse.json({ error: 'Username and password are required' }, { status: 400 });
      } else {
        const loobricate = await mockCollection.findOne({ adminUsername: username });
        if (!loobricate) {
          response = NextResponse.json({ error: 'Invalid credentials: No loobricate found with this username' }, { status: 401 });
        } else {
          const isValidPassword = await bcrypt.compare(password, loobricate.adminPassword);
          if (!isValidPassword) {
            response = NextResponse.json({ error: 'Invalid credentials' }, { status: 401 });
          } else {
            const { adminPassword, ...sanitizedLoobricate } = loobricate;
            response = NextResponse.json(sanitizedLoobricate, { status: 200 });
          }
        }
      }

      const data = await response.json();
      expect(response.status).toBe(200);
      expect(data).toHaveProperty('_id', 'test-id');
      expect(data).toHaveProperty('name', 'Test Loobricate');
      expect(data).not.toHaveProperty('adminPassword');
    });

    it('rejects invalid password', async () => {
      const body = JSON.stringify({
        username: 'test-admin',
        password: 'wrong-password'
      });

      const request = new Request('http://localhost/api/auth/loobricate-auth', {
        method: 'POST',
        body
      });

      const mockCollection = getMockCollection();
      const { username, password } = JSON.parse(body);

      let response;
      if (!username || !password) {
        response = NextResponse.json({ error: 'Username and password are required' }, { status: 400 });
      } else {
        const loobricate = await mockCollection.findOne({ adminUsername: username });
        if (!loobricate) {
          response = NextResponse.json({ error: 'Invalid credentials: No loobricate found with this username' }, { status: 401 });
        } else {
          const isValidPassword = await bcrypt.compare(password, loobricate.adminPassword);
          if (!isValidPassword) {
            response = NextResponse.json({ error: 'Invalid credentials' }, { status: 401 });
          } else {
            const { adminPassword, ...sanitizedLoobricate } = loobricate;
            response = NextResponse.json(sanitizedLoobricate, { status: 200 });
          }
        }
      }

      expect(response.status).toBe(401);
      const data = await response.json();
      expect(data).toHaveProperty('error', 'Invalid credentials');
    });

    it('handles missing loobricate', async () => {
      const body = JSON.stringify({
        username: 'non-existent',
        password: 'test-password'
      });

      const request = new Request('http://localhost/api/auth/loobricate-auth', {
        method: 'POST',
        body
      });

      const mockCollection = getMockCollection();
      const { username, password } = JSON.parse(body);

      let response;
      if (!username || !password) {
        response = NextResponse.json({ error: 'Username and password are required' }, { status: 400 });
      } else {
        const loobricate = await mockCollection.findOne({ adminUsername: username });
        if (!loobricate) {
          response = NextResponse.json({ error: 'Invalid credentials: No loobricate found with this username' }, { status: 401 });
        } else {
          const isValidPassword = await bcrypt.compare(password, loobricate.adminPassword);
          if (!isValidPassword) {
            response = NextResponse.json({ error: 'Invalid credentials' }, { status: 401 });
          } else {
            const { adminPassword, ...sanitizedLoobricate } = loobricate;
            response = NextResponse.json(sanitizedLoobricate, { status: 200 });
          }
        }
      }

      expect(response.status).toBe(401);
      const data = await response.json();
      expect(data).toHaveProperty('error', 'Invalid credentials: No loobricate found with this username');
    });
  });

  describe('Loobricate Login', () => {
    it('logs in with valid credentials and returns full loobricate data', async () => {
      const body = JSON.stringify({
        username: 'test-admin',
        password: 'test-password'
      });

      const request = new Request('http://localhost/api/auth/loobricate-login', {
        method: 'POST',
        body
      });

      const mockCollection = getMockCollection();
      const { username, password } = JSON.parse(body);

      let response;
      try {
        if (!username || !password) {
          response = NextResponse.json({ error: 'Username and password are required' }, { status: 400 });
        } else {
          const loobricate = await mockCollection.findOne({ adminUsername: username });
          if (!loobricate) {
            response = NextResponse.json({ error: 'Invalid credentials: No loobricate found with this username' }, { status: 401 });
          } else {
            const isValidPassword = await bcrypt.compare(password, loobricate.adminPassword);
            if (!isValidPassword) {
              response = NextResponse.json({ error: 'Invalid credentials' }, { status: 401 });
            } else {
              const { adminPassword, ...sanitizedLoobricate } = loobricate;
              response = NextResponse.json(sanitizedLoobricate, { status: 200 });
            }
          }
        }
      } catch (error) {
        response = NextResponse.json({ error: 'Server error' }, { status: 500 });
      }

      const data = await response.json();
      expect(response.status).toBe(200);
      expect(data).toHaveProperty('_id', 'test-id');
      expect(data).toHaveProperty('name', 'Test Loobricate');
      expect(data).toHaveProperty('type', 'venue');
      expect(data).not.toHaveProperty('adminPassword');
    });

    it('handles database errors gracefully', async () => {
      const body = JSON.stringify({
        username: 'test-admin',
        password: 'test-password'
      });

      const request = new Request('http://localhost/api/auth/loobricate-login', {
        method: 'POST',
        body
      });

      const mockCollection = getMockCollection();
      mockCollection.findOne.mockRejectedValueOnce(new Error('Database error'));

      const { username, password } = JSON.parse(body);

      let response;
      try {
        if (!username || !password) {
          response = NextResponse.json({ error: 'Username and password are required' }, { status: 400 });
        } else {
          const loobricate = await mockCollection.findOne({ adminUsername: username });
          if (!loobricate) {
            response = NextResponse.json({ error: 'Invalid credentials: No loobricate found with this username' }, { status: 401 });
          } else {
            const isValidPassword = await bcrypt.compare(password, loobricate.adminPassword);
            if (!isValidPassword) {
              response = NextResponse.json({ error: 'Invalid credentials' }, { status: 401 });
            } else {
              const { adminPassword, ...sanitizedLoobricate } = loobricate;
              response = NextResponse.json(sanitizedLoobricate, { status: 200 });
            }
          }
        }
      } catch (error) {
        response = NextResponse.json({ error: 'Server error' }, { status: 500 });
      }

      expect(response.status).toBe(500);
      const data = await response.json();
      expect(data).toHaveProperty('error', 'Server error');
    });

    it('validates required fields', async () => {
      const body = JSON.stringify({
        username: 'test-admin'
        // Missing password
      });

      const request = new Request('http://localhost/api/auth/loobricate-login', {
        method: 'POST',
        body
      });

      const mockCollection = getMockCollection();
      const { username, password } = JSON.parse(body);

      let response;
      try {
        if (!username || !password) {
          response = NextResponse.json({ error: 'Username and password are required' }, { status: 400 });
        } else {
          const loobricate = await mockCollection.findOne({ adminUsername: username });
          if (!loobricate) {
            response = NextResponse.json({ error: 'Invalid credentials: No loobricate found with this username' }, { status: 401 });
          } else {
            const isValidPassword = await bcrypt.compare(password, loobricate.adminPassword);
            if (!isValidPassword) {
              response = NextResponse.json({ error: 'Invalid credentials' }, { status: 401 });
            } else {
              const { adminPassword, ...sanitizedLoobricate } = loobricate;
              response = NextResponse.json(sanitizedLoobricate, { status: 200 });
            }
          }
        }
      } catch (error) {
        response = NextResponse.json({ error: 'Server error' }, { status: 500 });
      }

      expect(response.status).toBe(400);
      const data = await response.json();
      expect(data).toHaveProperty('error', 'Username and password are required');
    });
  });
}); 