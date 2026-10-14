/**
 * Turns the configured cookies into a file on disk that yt-dlp can read.
 *
 * YouTube refuses anonymous downloads from datacenter addresses, and a signed-in
 * cookies file is the fix that does not depend on renting a residential IP. The
 * awkward part is delivery: a free host has no persistent disk and no shell, so
 * there is nowhere to upload a file to. `YTDLP_COOKIES_B64` carries the whole
 * file as one environment variable instead — paste a fresh value, the host
 * restarts, and the file is written again on boot.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { config } from '../config.js';
import { logger } from '../logger.js';

/** A Netscape cookies.txt is tab-separated, usually under a `# Netscape` header. */
const looksLikeCookieFile = (text) => text.includes('\t') && /youtube\.com|google\.com/i.test(text);

/**
 * Writes the cookies file if one is configured, and points `config` at it.
 * Returns a one-line status for the boot log — never throws: missing or stale
 * cookies degrade the service, they do not stop it starting.
 */
export function materialiseCookies() {
  const encoded = (config.bin.ytdlpCookiesB64 || '').trim();
  if (encoded) {
    try {
      const text = Buffer.from(encoded, 'base64').toString('utf8');
      if (!looksLikeCookieFile(text)) {
        return 'YTDLP_COOKIES_B64 is set but does not look like a cookies.txt — ignoring it.';
      }
      const file = path.join(os.tmpdir(), 'aster-cookies.txt');
      fs.writeFileSync(file, text, { mode: 0o600 });
      config.bin.ytdlpCookies = file;
      const lines = text.split('\n').filter((l) => l.trim() && !l.startsWith('#')).length;
      return `Cookies loaded from YTDLP_COOKIES_B64 (${lines} entries).`;
    } catch (err) {
      return `YTDLP_COOKIES_B64 could not be decoded: ${err.message}`;
    }
  }

  const file = config.bin.ytdlpCookies;
  if (file) {
    return fs.existsSync(file)
      ? `Cookies loaded from ${file}.`
      : `YTDLP_COOKIES_PATH points at ${file}, which does not exist.`;
  }

  if (config.bin.ytdlpCookiesDir) return `Cookie pool directory: ${config.bin.ytdlpCookiesDir}.`;

  return 'No cookies configured. New YouTube videos will need a proxy, or will be refused.';
}

/** Whether yt-dlp currently has any cookies to send, for diagnostics. */
export function cookiesPresent() {
  const file = config.bin.ytdlpCookies;
  return Boolean((file && fs.existsSync(file)) || config.bin.ytdlpCookiesDir);
}

export default materialiseCookies;
