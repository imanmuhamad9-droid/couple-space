import { NextResponse, type NextRequest } from 'next/server'
import { COOKIE, peranDariCookie } from '@/lib/sesi'

// Gerbang pertama: belum masuk -> /login, tamu -> hanya /gantian.
// Ini bukan satu-satunya pengaman: Server Action mengecek peran sendiri (lihat lib/action.ts).
export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl
  if (pathname === '/login' || pathname.startsWith('/g/')) return NextResponse.next()

  const peran = await peranDariCookie(req.cookies.get(COOKIE)?.value)
  if (!peran) return NextResponse.redirect(new URL('/login', req.url))
  if (peran === 'tamu' && pathname !== '/gantian') return NextResponse.redirect(new URL('/gantian', req.url))
  return NextResponse.next()
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|icons|manifest.webmanifest).*)'],
}
