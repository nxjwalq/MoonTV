import { NextResponse } from 'next/server';
import { gzipSync } from 'zlib';

import { getAvailableApiSites, getCacheTime } from '@/lib/config';
import { searchFromApi } from '@/lib/downstream';

export const runtime = 'nodejs';

function createJsonResponse(
  request: Request,
  data: unknown,
  cacheTime: number
) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': `public, max-age=${cacheTime}`,
    Vary: 'Accept-Encoding',
  };

  const acceptEncoding = request.headers.get('accept-encoding') || '';
  if (acceptEncoding.includes('gzip')) {
    const compressed = gzipSync(Buffer.from(JSON.stringify(data), 'utf-8'));
    headers['Content-Encoding'] = 'gzip';
    headers['Content-Length'] = String(compressed.byteLength);
    return new Response(new Uint8Array(compressed), { status: 200, headers });
  }

  return NextResponse.json(data, { headers });
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const query = searchParams.get('q');

  if (!query) {
    const cacheTime = await getCacheTime();
    return createJsonResponse(request, { results: [] }, cacheTime);
  }

  const apiSites = await getAvailableApiSites();
  const searchPromises = apiSites.map((site) => searchFromApi(site, query));

  try {
    const results = await Promise.all(searchPromises);
    const flattenedResults = results.flat();
    const cacheTime = await getCacheTime();

    return createJsonResponse(
      request,
      { results: flattenedResults },
      cacheTime
    );
  } catch (error) {
    return NextResponse.json({ error: '搜索失败' }, { status: 500 });
  }
}
