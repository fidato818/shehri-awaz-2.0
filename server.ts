import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT ?? 3000);
const MODEL = 'gemini-4-hydrogen';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in the environment.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function parseDataUrl(dataUrl?: string): { mimeType: string; data: string } | null {
  if (!dataUrl || !dataUrl.startsWith('data:')) return null;
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return null;
  return { mimeType: match[1], data: match[2] };
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'shehri-awaz-agents' });
  });

  // 1. Detection Agent
  app.post('/api/agents/detect', async (req: Request, res: Response) => {
    try {
      const ai = getAiClient();
      const { categoryLabel, description, area, lat, lng, photoDataUrl } = req.body as {
        categoryLabel?: string;
        description?: string;
        area?: string;
        lat?: number;
        lng?: number;
        photoDataUrl?: string;
      };

      const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
      const img = parseDataUrl(photoDataUrl);
      if (img && img.mimeType !== 'image/svg+xml') {
        parts.push({ inlineData: img });
      }
      parts.push({
        text: `Analyze this Karachi civic complaint.
Citizen selected category: ${categoryLabel ?? 'Civic Issue'}
Neighborhood: ${area ?? 'Karachi'} (${lat ?? 24.92}, ${lng ?? 67.09})
Note: ${description || 'None provided'}

Classify severity (P1 life-threatening emergency e.g. open manhole/live wire/major collapse, P2 urgent, P3 standard, P4 minor, P5 cosmetic), route to one Karachi agency (KMC, KWSB, K-Electric, NHA, Cantonment), estimate repair cost in PKR, and provide confidence 0-1 plus brief reasoning.`,
      });

      const response = await ai.models.generateContent({
        model: MODEL,
        contents: { parts },
        config: {
          systemInstruction:
            'You are the Shehri Awaz Detection Agent for Karachi municipal operations. Always return concise, grounded JSON.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              issueType: { type: Type.STRING },
              issueTypeUr: { type: Type.STRING },
              severityCode: { type: Type.STRING },
              sev: { type: Type.STRING },
              deptCode: { type: Type.STRING },
              department: { type: Type.STRING },
              departmentUr: { type: Type.STRING },
              confidence: { type: Type.NUMBER },
              estimatedCostPkr: { type: Type.NUMBER },
              reasoning: { type: Type.STRING },
            },
            required: [
              'issueType',
              'issueTypeUr',
              'severityCode',
              'sev',
              'deptCode',
              'department',
              'departmentUr',
              'confidence',
              'estimatedCostPkr',
              'reasoning',
            ],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Detection Agent failed';
      res.status(500).json({ error: msg });
    }
  });

  // 2. Routing Agent
  app.post('/api/agents/route', async (req: Request, res: Response) => {
    try {
      const ai = getAiClient();
      const { issueTitle, area, deptCode, severityCode, officers } = req.body as {
        issueTitle: string;
        area: string;
        deptCode: string;
        severityCode: string;
        officers: Array<{ name: string; deptCode: string; activeCount: number; status: string }>;
      };

      const response = await ai.models.generateContent({
        model: MODEL,
        contents: `Issue: ${issueTitle} (${severityCode}) at ${area}. Target agency: ${deptCode}.
Available field officers: ${JSON.stringify(officers)}.
Select the best officer balancing department match, lowest active workload, and urgency. Return JSON.`,
        config: {
          systemInstruction:
            'You are the Karachi Civic Routing Agent. Balance officer workload and urgency P1-P5 cleanly.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              assignedOfficer: { type: Type.STRING },
              deptCode: { type: Type.STRING },
              slaHours: { type: Type.INTEGER },
              routeNote: { type: Type.STRING },
            },
            required: ['assignedOfficer', 'deptCode', 'slaHours', 'routeNote'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Routing Agent failed';
      res.status(500).json({ error: msg });
    }
  });

  // 3. Verification Agent (Before/After Vision check)
  app.post('/api/agents/verify', async (req: Request, res: Response) => {
    try {
      const ai = getAiClient();
      const { issueTitle, beforePhotoUrl, afterPhotoUrl } = req.body as {
        issueTitle: string;
        beforePhotoUrl?: string;
        afterPhotoUrl?: string;
      };

      const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
      const bImg = parseDataUrl(beforePhotoUrl);
      const aImg = parseDataUrl(afterPhotoUrl);
      if (bImg && bImg.mimeType !== 'image/svg+xml') parts.push({ inlineData: bImg });
      if (aImg && aImg.mimeType !== 'image/svg+xml') parts.push({ inlineData: aImg });

      parts.push({
        text: `Verify repair completion for Karachi civic issue "${issueTitle}". Compare before and after evidence (if images attached) and evaluate whether citizen confirmation should be triggered.`,
      });

      const response = await ai.models.generateContent({
        model: MODEL,
        contents: { parts },
        config: {
          systemInstruction:
            'You are the Shehri Awaz Verification Agent. Provide honest visual verification scores without exaggerating.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              fixedLikely: { type: Type.BOOLEAN },
              confidence: { type: Type.NUMBER },
              summary: { type: Type.STRING },
              summaryUr: { type: Type.STRING },
            },
            required: ['fixedLikely', 'confidence', 'summary', 'summaryUr'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Verification Agent failed';
      res.status(500).json({ error: msg });
    }
  });

  // 4. Follow-Up Agent (Scheduled / On-Demand SLA Monitor)
  app.post('/api/agents/follow-up', async (req: Request, res: Response) => {
    try {
      const ai = getAiClient();
      const { issues } = req.body as {
        issues: Array<{ id: string; title: string; status: string; severityCode?: string; age: string; dept: string }>;
      };

      const response = await ai.models.generateContent({
        model: MODEL,
        contents: `Evaluate these active Karachi civic complaints for SLA reminders or 2x SLA escalation drafts: ${JSON.stringify(issues.slice(0, 12))}`,
        config: {
          systemInstruction:
            'You are the Shehri Awaz Follow-Up Agent running SLA governance checks every 6 hours.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              checkedCount: { type: Type.INTEGER },
              reminders: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    issueId: { type: Type.STRING },
                    action: { type: Type.STRING },
                    draftMessage: { type: Type.STRING },
                  },
                  required: ['issueId', 'action', 'draftMessage'],
                },
              },
            },
            required: ['checkedCount', 'reminders'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Follow-Up Agent failed';
      res.status(500).json({ error: msg });
    }
  });

  // 5. Governance Agent (HITL Gate)
  app.post('/api/agents/governance', async (req: Request, res: Response) => {
    try {
      const {
        severityCode,
        action,
        confidence,
        estimatedCostPkr,
        minConfidenceThreshold = 0.7,
        maxAutoApprovePkr = 50000,
      } = req.body as {
        severityCode: string;
        action: string;
        confidence: number;
        estimatedCostPkr: number;
        minConfidenceThreshold?: number;
        maxAutoApprovePkr?: number;
      };

      const reasons: string[] = [];
      if (severityCode === 'P1') reasons.push('Severity P1 critical safety hazard');
      if (action === 'escalation') reasons.push('Escalation action requested');
      if (confidence < minConfidenceThreshold) {
        reasons.push(`AI confidence ${(confidence * 100).toFixed(0)}% below ${(minConfidenceThreshold * 100).toFixed(0)}% threshold`);
      }
      if (estimatedCostPkr > maxAutoApprovePkr) {
        reasons.push(`Estimated repair PKR ${estimatedCostPkr.toLocaleString()} exceeds auto-approval limit`);
      }

      res.json({
        requiresApproval: reasons.length > 0,
        reason: reasons.join(' · ') || 'Within autonomous operating thresholds',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Governance Agent failed';
      res.status(500).json({ error: msg });
    }
  });

  // 6. Push Notification Dispatch Bridge
  app.post('/api/notifications', (req: Request, res: Response) => {
    const { role, issueId, title, body } = req.body as {
      role?: string;
      issueId?: string;
      title?: string;
      body?: string;
    };
    res.json({
      dispatched: true,
      role: role ?? 'citizen',
      issueId: issueId ?? '',
      title: title ?? 'Shehri Awaz Update',
      body: body ?? '',
      sentAt: new Date().toISOString(),
    });
  });

  // Mount Vite dev middleware or serve static build
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Shehri Awaz server listening on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Server startup failed:', err);
  process.exit(1);
});
