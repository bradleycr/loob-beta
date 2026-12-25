import { NextRequest } from 'next/server'
import {
  ADMIN_SESSION_COOKIE,
  ADMIN_SESSION_TTL_SECONDS,
  adminSessionCookieOptions,
  createAdminSessionToken,
  verifyAdminSession,
} from '../admin/auth/helpers'
import { createSessionToken } from '../../../lib/sessionToken'

const SECRET = 'admin-auth-unit-test-secret-0123456789abcdef'
const adminUser = {
  _id: 'admin-1',
  pseudonym: 'admin',
  dataType: 'userAccount',
  isAdmin: true,
}

const mockFindOne = jest.fn(async (_query: any) => null as any)
const mockCollection = jest.fn(async () => ({ findOne: mockFindOne }))
const mockCookieSet = jest.fn()

jest.mock('../../../lib/db/index', () => ({
  getDb: () => ({
    collection: (...args: any[]) => mockCollection(...args),
  }),
}))

jest.mock('next/headers', () => ({
  cookies: async () => ({ set: mockCookieSet }),
}))

function requestWithCookie(value?: string) {
  return new NextRequest('http://localhost/api/admin/check-auth', {
    headers: value ? { cookie: `${ADMIN_SESSION_COOKIE}=${value}` } : {},
  })
}

describe('admin session auth', () => {
  const originalSecret = process.env.SESSION_SECRET

  beforeEach(() => {
    process.env.SESSION_SECRET = SECRET
    mockFindOne.mockReset()
    mockFindOne.mockResolvedValue(adminUser)
    mockCollection.mockClear()
    mockCookieSet.mockClear()
  })

  afterEach(() => {
    if (originalSecret === undefined) delete process.env.SESSION_SECRET
    else process.env.SESSION_SECRET = originalSecret
  })

  it('accepts a valid signed token and looks up the admin user', async () => {
    const token = createAdminSessionToken('admin-1')
    await expect(verifyAdminSession(requestWithCookie(token))).resolves.toEqual(adminUser)
    expect(mockCollection).toHaveBeenCalledWith('usersandloobricates')
    expect(mockFindOne).toHaveBeenCalledWith({
      _id: 'admin-1',
      dataType: 'userAccount',
      isAdmin: true,
    })
  })

  it('rejects an unsigned JSON admin cookie', async () => {
    const forged = JSON.stringify({
      adminId: 'admin-1',
      role: 'admin',
      exp: Date.now() + 60_000,
    })
    await expect(verifyAdminSession(requestWithCookie(forged))).rejects.toThrow('Unauthorized')
    expect(mockFindOne).not.toHaveBeenCalled()
  })

  it('rejects the old raw admin id cookie', async () => {
    await expect(verifyAdminSession(requestWithCookie('admin-1'))).rejects.toThrow('Unauthorized')
    expect(mockFindOne).not.toHaveBeenCalled()
  })

  it('rejects missing, tampered, and expired tokens', async () => {
    const token = createAdminSessionToken('admin-1')
    const [payload] = token.split('.')
    const forgedPayload = Buffer.from(
      JSON.stringify({ adminId: 'admin-1', role: 'admin', exp: Date.now() + 60_000 })
    ).toString('base64url')

    await expect(verifyAdminSession(requestWithCookie())).rejects.toThrow('Unauthorized')
    await expect(verifyAdminSession(requestWithCookie(`${payload}.bad`))).rejects.toThrow('Unauthorized')
    await expect(verifyAdminSession(requestWithCookie(`${forgedPayload}.bad`))).rejects.toThrow('Unauthorized')

    const expired = createAdminSessionToken(
      'admin-1',
      Date.now() - (ADMIN_SESSION_TTL_SECONDS + 1) * 1000
    )
    await expect(verifyAdminSession(requestWithCookie(expired))).rejects.toThrow('Unauthorized')
    expect(mockFindOne).not.toHaveBeenCalled()
  })

  it('rejects tokens without the admin role or expiry', async () => {
    const wrongRole = createSessionToken({
      adminId: 'admin-1',
      role: 'user',
      exp: Date.now() + 60_000,
    })
    const noExpiry = createSessionToken({ adminId: 'admin-1', role: 'admin' } as any)

    await expect(verifyAdminSession(requestWithCookie(wrongRole))).rejects.toThrow('Unauthorized')
    await expect(verifyAdminSession(requestWithCookie(noExpiry))).rejects.toThrow('Unauthorized')
    expect(mockFindOne).not.toHaveBeenCalled()
  })

  it('rejects a valid token whose admin account no longer exists', async () => {
    mockFindOne.mockResolvedValue(null)
    const token = createAdminSessionToken('deleted-admin')
    await expect(verifyAdminSession(requestWithCookie(token))).rejects.toThrow('Unauthorized')
  })

  it('issues secure httpOnly sameSite cookies for 24 hours', () => {
    expect(adminSessionCookieOptions()).toMatchObject({
      httpOnly: true,
      sameSite: 'strict',
      maxAge: ADMIN_SESSION_TTL_SECONDS,
      path: '/',
    })
  })

  it('clears the cookie on logout with the same cookie options', async () => {
    const { POST } = await import('../admin/logout/route')
    const response = await POST()
    expect(response.status).toBe(200)
    expect(mockCookieSet).toHaveBeenCalledWith(
      ADMIN_SESSION_COOKIE,
      '',
      expect.objectContaining({
        httpOnly: true,
        sameSite: 'strict',
        path: '/',
        maxAge: 0,
      })
    )
  })
})
