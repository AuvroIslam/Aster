/** Understanding a spoken request the browser's own phrase list did not catch. */
import { Router } from 'express';
import { asyncRoute, badRequest } from '../errors.js';
import { logger } from '../logger.js';
import { generateJson } from '../services/gemma.js';
import { buildCommandPrompt } from '../prompts/command.js';

export const commandRouter = Router();

const LANGUAGES = { bn: 'Bangla', en: 'English' };

/**
 * Picks one of the commands the client says are available right now.
 *
 * The client sends its own command list with every call, so the model can only
 * ever name something the current page can actually do — there is no list of
 * actions on the server that could drift out of step with the interface.
 */
commandRouter.post(
  '/api/command',
  asyncRoute(async (req, res) => {
    const text = String(req.body?.text || '').trim();
    if (!text) throw badRequest('Provide the `text` that was spoken.');
    if (text.length > 400) throw badRequest('That is too long to be a command.');

    const commands = (Array.isArray(req.body?.commands) ? req.body.commands : [])
      .filter((c) => c && typeof c.id === 'string')
      .slice(0, 60)
      .map((c) => ({
        id: String(c.id).slice(0, 60),
        help: String(c.help || '').slice(0, 120),
        takesArg: Boolean(c.takesArg),
        phrases: (Array.isArray(c.phrases) ? c.phrases : [])
          .filter((p) => typeof p === 'string')
          .slice(0, 4)
          .map((p) => p.slice(0, 60)),
      }));

    if (!commands.length) throw badRequest('Provide the `commands` available on this page.');

    const lang = req.body?.lang === 'bn' ? 'bn' : 'en';
    const page = String(req.body?.page || 'a page in Aster').slice(0, 60);

    const { json } = await generateJson({
      prompt: buildCommandPrompt({ text, page, language: LANGUAGES[lang], commands }),
      temperature: 0,
      maxOutputTokens: 300,
      thinkingLevel: 'minimal',
    });

    // Only ids the client offered are allowed back out.
    const id = commands.some((c) => c.id === json?.id) ? json.id : null;
    const arg = id && typeof json?.arg === 'string' ? json.arg.slice(0, 400).trim() : '';
    const reply = typeof json?.reply === 'string' ? json.reply.slice(0, 300).trim() : '';

    logger.info(`Command "${text.slice(0, 60)}" understood as ${id ?? 'nothing'}`);
    res.json({ id, arg, reply: id ? '' : reply });
  })
);
