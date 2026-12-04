import { NextResponse, type NextRequest } from 'next/server';
import { hostGuard } from '@/lib/guard';

/** Rejects requests whose Host or Origin is not local (DNS rebinding, cross-site reads). */
export function proxy(request: NextRequest) {
  const rejected = hostGuard(request.headers);
  if (rejected === null) return NextResponse.next();
  console.warn(`blocked request: host ${rejected}`);
  if (request.nextUrl.pathname.startsWith('/api/')) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  return new NextResponse('forbidden', { status: 403, headers: { 'content-type': 'text/plain' } });
}

/** Everything except static assets that carry no data. */
export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon\\.ico).*)'],
};
