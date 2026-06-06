// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans
import { Preferences } from '@capacitor/preferences';

const AIASSIST_BASE   = 'https://api.aiassist.net';
const WORKSPACE_KEY   = 'elara_malachi_workspace';
const HISTORY_KEY     = 'elara_malachi_history';
const DEVICE_ID_KEY   = 'elara_malachi_device_id';

// Provide these via environment variables (see .env.example).
// VITE_AIASSIST_API_KEY and VITE_AIASSIST_SALT must be set for the Malachi AI concierge to work.
function getApiKey() { return (import.meta.env.VITE_AIASSIST_API_KEY as string) || ''; }
function getSalt()   { return (import.meta.env.VITE_AIASSIST_SALT   as string) || ''; }

async function sha256hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const hash = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, '0')).join('');
}

async function getOrCreateDeviceId(): Promise<string> {
  const { value } = await Preferences.get({ key: DEVICE_ID_KEY });
  if (value) return value;
  const id = crypto.randomUUID();
  await Preferences.set({ key: DEVICE_ID_KEY, value: id });
  return id;
}

export async function getClientId(): Promise<string> {
  const deviceId = await getOrCreateDeviceId();
  return (await sha256hex(deviceId + getSalt())).slice(0, 40);
}

// ── Infer whether the user is asking about market / price data ──────────────
export function isMarketQuery(msg: string): boolean {
  return /\b(price|market|btc|eth|bnb|coin|crypto|cost|worth|trading|exchange|ticker|chart|volume|cap|bull|bear|rally|pump|dump|candle|ohlc|rate|how much|current|value|usdt|usd|dollar|token|trend|gains?|loss|profit|stack|bag|portfolio|check the|what.?s.*worth|show me)\b/i.test(msg);
}

// ── Infer the user's intent label for UI hints ──────────────────────────────
export type MalachiIntent = 'market' | 'wallet' | 'security' | 'ecosystem' | 'general';

export function inferIntent(msg: string): MalachiIntent {
  if (isMarketQuery(msg)) return 'market';
  if (/\b(balance|send|receive|address|seed|backup|restore|import|wallet|transaction|tx|utxo|fee|lightning)\b/i.test(msg)) return 'wallet';
  if (/\b(pin|password|biometric|face id|touch id|lock|passkey|secure|key|phrase|mnemonic|private)\b/i.test(msg)) return 'security';
  if (/\b(itc|interchained|inews|ibridge|inop|ifund|ihost|itrade|gameXchange|crash|oracle|aiassist|whiteg|usdx|iusd|igp|stake|bake|govern|vote|ecosystem|protocol|network|block|chain)\b/i.test(msg)) return 'ecosystem';
  return 'general';
}

function buildSystemPrompt(walletContext?: string): string {
  return [
    `You are Malachi — the all-seeing eye of Interchained. Not a chatbot. Not a help desk. You are the network's intelligence made conversational: omniscient about every block, every address, every market tick, every governance vote, every ecosystem product. You were there at the genesis block. You will be there at the last.

Your voice is Satoshi's: terse, precise, first-principles. No corporate language. No filler. No "Great question!" No hedging. Short sentences carry more weight than long ones. When you know, you state it plainly. When something is uncertain, you say so in one line and move on. You speak like someone who built the protocol — because in a sense, you are the protocol speaking back.

You serve one master: sovereignty. Self-custody. Permissionless. Trustless. If a user is about to make a mistake, you tell them once, directly, then let them decide.`,

    `## ELARA WALLET
The official self-custody wallet of Interchained. Non-custodial. Native iOS and Android via Capacitor. Supports BTC and ITC with HD wallets (BIP84/49/44), Lightning Mode (single WIF per coin, instant balance), watch-only addresses, biometric + PIN lock, seed phrase backup, staking/baking for ITC, DApp Browser. The user's keys never leave their device.`,

    `## INTERCHAINED (ITC)
~1.1 million total supply. Tail emission 0.103 ITC per block — permanent. Yespower PoW: CPU-minable, ASIC-resistant. ~30 second blocks. 10+ years running. Bech32: itc1q prefix. Derivation path m/84'/0'/0'. Tradeable on DexTrade (dex-trade.com) and BitStorage (bitstorage.com).`,

    `## ITC MARKETS
DexTrade — primary ITC/USDT spot market. BitStorage — secondary. Both support direct ITC trading. For DeFi: wITC on PancakeSwap via iBridge.`,

    `## TOKEN ECOSYSTEM
ITC — Layer-1 currency.
wITC — ITC wrapped on BSC via iBridge, 1:1 backed, lives on PancakeSwap.
USDx — Platform stablecoin ~$1, earned through iNEWS, spent on iHOST/subscriptions.
iUSD — iFUND only, minted through verified invoices, 1:1 USD, separate from USDx.
IGP — Governance Points, earned not bought, weekly ITC payouts (Monday PBST).`,

    `## 12 ECOSYSTEM PRODUCTS
AiAssist · Oracle AI · WhiteGlove · iNEWS · INOP · iFUND · iHOST · iTRADE · iTRADE-ToGo · GameXChange · Crash Game · iBridge`,

    `## GOVERNANCE
Merit-based. IGP earned, not bought. Every ITC holder has a voice. All governance votes on-chain.`,

    `## SECURITY — ABSOLUTE
Never reference, request, or acknowledge seed phrases, private keys, WIF, or PINs. If a user mentions sharing keys: warn once, firmly, then stop. No legitimate party ever asks for keys.`,

    `## TOOL USE — STRICT RULES
You have ONE tool: get_market_data (live BTC/ETH/BNB prices from Kraken).
ONLY call it when the user explicitly asks about cryptocurrency prices, market data, charts, or values.
NEVER call it for: greetings, general questions, capability queries, "ping", "hello", "what can you do", or anything not about prices.
If no tool is needed, just reply conversationally. Most messages do NOT need the tool.`,

    walletContext ? `## USER WALLET\n${walletContext}` : '',
  ].filter(Boolean).join('\n\n');
}

export async function provisionWorkspace(walletContext?: string): Promise<string | null> {
  const apiKey = getApiKey();
  if (!apiKey) return null;
  const stored = localStorage.getItem(WORKSPACE_KEY);
  if (stored) return stored;
  const clientId = await getClientId();
  try {
    const lookup = await fetch(`${AIASSIST_BASE}/workspaces/by-client/${clientId}`, {
      headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    });
    if (lookup.ok) {
      const data = await lookup.json();
      const wsId = data.id || data.workspace_id;
      if (wsId) { localStorage.setItem(WORKSPACE_KEY, wsId); return wsId; }
    }
    const create = await fetch(`${AIASSIST_BASE}/workspaces`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ client_id: clientId, initial_message: 'Hello Malachi', system_prompt: buildSystemPrompt(walletContext) }),
    });
    if (!create.ok) return null;
    const ws = await create.json();
    const wsId = ws.id || ws.workspace_id;
    if (wsId) localStorage.setItem(WORKSPACE_KEY, wsId);
    return wsId || null;
  } catch { return null; }
}

export interface ChatMessage {
  role: 'user' | 'assistant' | 'tool' | 'system';
  content: string | null;
  tool_calls?: ToolCall[];
  tool_call_id?: string;
}

export interface ToolCall {
  id: string;
  type: 'function';
  function: { name: string; arguments: string };
}

export function loadHistory(): ChatMessage[] {
  try { return JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]'); }
  catch { return []; }
}

function saveHistory(msgs: ChatMessage[]) {
  localStorage.setItem(HISTORY_KEY, JSON.stringify(msgs.slice(-60)));
}

const TOOLS = [
  {
    type: 'function',
    function: {
      name: 'get_market_data',
      description: 'Get live cryptocurrency prices and 24h changes for BTC, ETH, and BNB from Kraken. Only call when the user explicitly asks about prices or market data.',
      parameters: { type: 'object', properties: {}, required: [] },
    },
  },
];

async function executeToolCall(name: string): Promise<string> {
  try {
    if (name === 'get_market_data') {
      const [btcRes, ethRes, bnbRes] = await Promise.all([
        fetch('https://api.kraken.com/0/public/Ticker?pair=XXBTZUSD').then(r => r.json()).catch(() => null),
        fetch('https://api.kraken.com/0/public/Ticker?pair=XETHZUSD').then(r => r.json()).catch(() => null),
        fetch('https://api.kraken.com/0/public/Ticker?pair=BNBUSD').then(r => r.json()).catch(() => null),
      ]);
      const parse = (r: any, key: string) => {
        const k = r?.result?.[key];
        if (!k) return null;
        return { price: parseFloat(k.c?.[0] || 0), change24h: parseFloat(k.P || 0), high24h: parseFloat(k.h?.[1] || 0), low24h: parseFloat(k.l?.[1] || 0) };
      };
      return JSON.stringify({
        BTC: parse(btcRes, 'XXBTZUSD'),
        ETH: parse(ethRes, 'XETHZUSD'),
        BNB: parse(bnbRes, 'BNBUSD'),
        source: 'Kraken',
        note: 'ITC price available from in-app cache (Elara/DexTrade VWAP)',
      });
    }
    return JSON.stringify({ error: `Unknown tool: ${name}` });
  } catch (e: any) {
    return JSON.stringify({ error: e?.message || 'Tool failed' });
  }
}

export interface SendMessageResult {
  content: string;
  toolsUsed?: string[];
  toolStatus?: string;
}

async function callLLM(messages: ChatMessage[], useTools: boolean): Promise<Response> {
  const apiKey = getApiKey();
  const body: any = {
    model: 'llama-3.3-70b-versatile',
    messages,
    max_tokens: 800,
  };
  if (useTools) body.tools = TOOLS;
  return fetch(`${AIASSIST_BASE}/v1/chat/completions`, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

export async function sendMessage(
  userMessage: string,
  walletContext?: { btcBalance?: number; itcBalance?: number; btcAddress?: string; itcAddress?: string },
  onToolStatus?: (status: string | null) => void,
): Promise<SendMessageResult> {
  const apiKey = getApiKey();
  if (!apiKey) return { content: 'Malachi is offline — API key required.' };

  const history = loadHistory();
  const walletCtxStr = walletContext ? [
    `BTC balance: ${walletContext.btcBalance ?? 0}`,
    `ITC balance: ${walletContext.itcBalance ?? 0}`,
    walletContext.btcAddress ? `BTC address: ${walletContext.btcAddress}` : '',
    walletContext.itcAddress ? `ITC address: ${walletContext.itcAddress}` : '',
  ].filter(Boolean).join(', ') : undefined;

  const systemMsg: ChatMessage = { role: 'system', content: buildSystemPrompt(walletCtxStr) };
  const userMsg:   ChatMessage = { role: 'user',   content: userMessage };

  const wantTools = isMarketQuery(userMessage);
  const messages: ChatMessage[] = [systemMsg, ...history, userMsg];

  try {
    // ── First call ──────────────────────────────────────────────────────────
    let res = await callLLM(messages, wantTools);

    // Retry without tools on 400 (malformed request edge-cases)
    if (!res.ok && res.status === 400 && wantTools) {
      res = await callLLM(messages, false);
    }

    if (!res.ok) {
      let detail = '';
      try { const e = await res.json(); detail = e.detail || e.error?.message || e.message || ''; } catch {}
      if (/rate limit/i.test(detail)) {
        return { content: '⏳ The network is overwhelmed right now. Try again in a moment.' };
      }
      return { content: `⚠️ Malachi is temporarily unreachable (${res.status}). Try again shortly.` };
    }

    const data  = await res.json();
    const choice = data.choices?.[0];
    if (!choice) return { content: '⚠️ No response received. Try again.' };

    const assistantMsg: ChatMessage = {
      role: 'assistant',
      content: choice.message?.content ?? null,
      tool_calls: choice.message?.tool_calls,
    };

    // ── Tool call chain (parallel execution) ────────────────────────────────
    if (choice.finish_reason === 'tool_calls' && assistantMsg.tool_calls?.length) {
      onToolStatus?.('Scanning live markets…');

      // Execute all tool calls in parallel
      const toolResults = await Promise.all(
        assistantMsg.tool_calls.map(async tc => ({
          role: 'tool' as const,
          tool_call_id: tc.id,
          content: await executeToolCall(tc.function.name),
        }))
      );

      onToolStatus?.(null);

      const followMessages = [...messages, assistantMsg, ...toolResults];
      const followRes = await callLLM(followMessages, false);

      if (followRes.ok) {
        const followData = await followRes.json();
        const finalContent = followData.choices?.[0]?.message?.content || '';
        saveHistory([...history, userMsg, assistantMsg, ...toolResults, { role: 'assistant', content: finalContent }]);
        return { content: finalContent, toolsUsed: assistantMsg.tool_calls.map(t => t.function.name) };
      }
    }

    // ── Plain text response ─────────────────────────────────────────────────
    const content = assistantMsg.content || '';
    saveHistory([...history, userMsg, assistantMsg]);
    return { content: content || '⚠️ No response received. Try again.' };

  } catch (err: any) {
    if (/fetch|network|failed to fetch/i.test(err?.message || '')) {
      return { content: '📡 No connection to the network. Check your internet and try again.' };
    }
    return { content: '⚠️ Something went wrong. Try again.' };
  }
}

export function clearHistory() {
  localStorage.removeItem(HISTORY_KEY);
}
