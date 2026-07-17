import Anthropic from '@anthropic-ai/sdk';
import { Session, User } from '../models.js';

let client = null;

function getClient() {
  if (!client && process.env.ANTHROPIC_API_KEY) {
    client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  }
  return client;
}

export async function generateNudge({ task, durationMinutes, recentSessions, userId, sessionId }) {
  const ai = getClient();
  if (!ai) {
    console.log('Claude API not configured — skipping nudge');
    return;
  }

  // Build context from recent sessions
  const totalMinutesThisWeek = recentSessions
    .filter(s => new Date(s.completedAt) > new Date(Date.now() - 7 * 24 * 60 * 60 * 1000))
    .reduce((sum, s) => sum + s.durationMinutes, 0);

  const sessionCount = recentSessions.length;

  const prompt = `You are a supportive focus coach for a body-doubling productivity app. A user just completed a focus session. Give them ONE short, specific, encouraging message (max 2 sentences). Be concrete, not generic. Reference their actual numbers. No emoji.

Session just completed:
- Task: "${task}"
- Duration: ${durationMinutes} minutes

Their history:
- Total sessions completed: ${sessionCount}
- Focus minutes this week: ${totalMinutesThisWeek}
- Recent tasks: ${recentSessions.slice(0, 3).map(s => `"${s.task}" (${s.durationMinutes}min)`).join(', ') || 'none yet'}

Write the nudge message only. No preamble, no labels, just the message itself.`;

  try {
    const message = await ai.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 150,
      messages: [{ role: 'user', content: prompt }],
    });

    const nudge = message.content[0]?.text?.trim();
    if (!nudge) return;

    // Store nudge on the session
    await Session.findByIdAndUpdate(sessionId, { nudge });

    // Store as user's latest nudge for quick access
    await User.findByIdAndUpdate(userId, {
      lastNudge: nudge,
      lastNudgeAt: new Date(),
    });

    console.log(`✨ Nudge generated for user ${userId}: "${nudge.slice(0, 60)}..."`);
  } catch (err) {
    console.error('Claude API error:', err.message);
  }
}
