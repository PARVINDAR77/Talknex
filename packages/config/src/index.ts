export const themeTokens = {
  colors: {
    midnight: {
      950: '#040711',
      900: '#060b18',
      850: '#081022',
      800: '#0b162f',
      700: '#112247',
      600: '#193368',
      500: '#234790'
    },
    emerald: {
      500: '#10b981',
      600: '#059669',
      accent: '#00f59b'
    },
    slate: {
      50: '#f8fafc',
      100: '#f1f5f9',
      200: '#e2e8f0',
      300: '#cbd5e1',
      400: '#94a3b8',
      500: '#64748b',
      600: '#475569',
      700: '#334155',
      800: '#1e293b',
      900: '#0f172a'
    }
  },
  typography: {
    fontSans: ['Inter', 'system-ui', 'sans-serif'],
    fontMono: ['JetBrains Mono', 'monospace']
  },
  shadows: {
    glowGreen: '0 0 25px rgba(0, 245, 155, 0.25)',
    glowNavy: '0 10px 30px -10px rgba(6, 11, 24, 0.5)',
    cardLight: '0 10px 30px -10px rgba(0, 0, 0, 0.05), 0 2px 6px -1px rgba(0, 0, 0, 0.03)'
  }
};

export interface VoiceProviderAdapterSpec {
  id: string;
  label: string;
  category: 'STT' | 'LLM' | 'TTS' | 'S2S';
  languages: string[];
  creditMultiplierBps: 100 | 160 | 250;
  tierLabel: 'Standard (1.0x)' | 'Ultra-Low Latency (1.6x)' | 'Premium S2S / Studio (2.5x)';
  defaultVoiceId?: string;
  supportsStreaming: boolean;
}

export const VOICE_PROVIDER_CATALOG: {
  stt: VoiceProviderAdapterSpec[];
  llm: VoiceProviderAdapterSpec[];
  tts: VoiceProviderAdapterSpec[];
} = {
  stt: [
    {
      id: 'sarvam',
      label: 'Sarvam Saaras (Indian Languages)',
      category: 'STT',
      languages: ['hi-IN', 'gu-IN', 'en-IN', 'mr-IN', 'ta-IN', 'te-IN', 'kn-IN', 'bn-IN'],
      creditMultiplierBps: 100,
      tierLabel: 'Standard (1.0x)',
      supportsStreaming: true
    },
    {
      id: 'deepgram',
      label: 'Deepgram Nova-3',
      category: 'STT',
      languages: ['en-IN', 'hi-IN', 'en-US'],
      creditMultiplierBps: 100,
      tierLabel: 'Standard (1.0x)',
      supportsStreaming: true
    },
    {
      id: 'groq_whisper',
      label: 'Groq Whisper Large v3 Turbo',
      category: 'STT',
      languages: ['hi-IN', 'gu-IN', 'en-IN'],
      creditMultiplierBps: 100,
      tierLabel: 'Standard (1.0x)',
      supportsStreaming: false
    },
    {
      id: 'sandbox',
      label: 'TalkNex Sandbox STT',
      category: 'STT',
      languages: ['hi-IN', 'gu-IN', 'en-IN'],
      creditMultiplierBps: 100,
      tierLabel: 'Standard (1.0x)',
      supportsStreaming: true
    }
  ],
  llm: [
    {
      id: 'groq',
      label: 'Groq Llama 3.3 70B',
      category: 'LLM',
      languages: ['hi-IN', 'gu-IN', 'en-IN'],
      creditMultiplierBps: 100,
      tierLabel: 'Standard (1.0x)',
      supportsStreaming: true
    },
    {
      id: 'gemini_flash',
      label: 'Google Gemini 2.5 Flash',
      category: 'LLM',
      languages: ['hi-IN', 'gu-IN', 'en-IN', 'mr-IN', 'ta-IN'],
      creditMultiplierBps: 100,
      tierLabel: 'Standard (1.0x)',
      supportsStreaming: true
    },
    {
      id: 'openai_gpt4o_mini',
      label: 'OpenAI GPT-4o Mini',
      category: 'LLM',
      languages: ['hi-IN', 'gu-IN', 'en-IN', 'en-US'],
      creditMultiplierBps: 100,
      tierLabel: 'Standard (1.0x)',
      supportsStreaming: true
    },
    {
      id: 'gemini_live',
      label: 'Google Gemini Live (Native Audio S2S)',
      category: 'S2S',
      languages: ['hi-IN', 'gu-IN', 'en-IN'],
      creditMultiplierBps: 250,
      tierLabel: 'Premium S2S / Studio (2.5x)',
      supportsStreaming: true
    },
    {
      id: 'openai_realtime',
      label: 'OpenAI Realtime Audio (Native S2S)',
      category: 'S2S',
      languages: ['en-IN', 'en-US', 'hi-IN'],
      creditMultiplierBps: 250,
      tierLabel: 'Premium S2S / Studio (2.5x)',
      supportsStreaming: true
    },
    {
      id: 'sandbox',
      label: 'TalkNex Sandbox Conversational Engine',
      category: 'LLM',
      languages: ['hi-IN', 'gu-IN', 'en-IN'],
      creditMultiplierBps: 100,
      tierLabel: 'Standard (1.0x)',
      supportsStreaming: true
    }
  ],
  tts: [
    {
      id: 'azure_neural',
      label: 'Azure Neural Voice (Swara / Dhwani / Aarav)',
      category: 'TTS',
      languages: ['hi-IN', 'gu-IN', 'en-IN', 'mr-IN', 'ta-IN', 'te-IN'],
      creditMultiplierBps: 100,
      tierLabel: 'Standard (1.0x)',
      defaultVoiceId: 'hi-IN-SwaraNeural',
      supportsStreaming: true
    },
    {
      id: 'sarvam_bulbul',
      label: 'Sarvam Bulbul Flash (Regional India)',
      category: 'TTS',
      languages: ['hi-IN', 'gu-IN', 'en-IN', 'mr-IN', 'ta-IN', 'te-IN', 'kn-IN', 'bn-IN'],
      creditMultiplierBps: 100,
      tierLabel: 'Standard (1.0x)',
      defaultVoiceId: 'anushka',
      supportsStreaming: true
    },
    {
      id: 'cartesia',
      label: 'Cartesia Sonic (Ultra-Fast)',
      category: 'TTS',
      languages: ['en-IN', 'hi-IN', 'en-US'],
      creditMultiplierBps: 160,
      tierLabel: 'Ultra-Low Latency (1.6x)',
      defaultVoiceId: 'sonic-indian-english',
      supportsStreaming: true
    },
    {
      id: 'elevenlabs',
      label: 'ElevenLabs Flash / Multilingual Studio',
      category: 'TTS',
      languages: ['en-IN', 'hi-IN', 'en-US'],
      creditMultiplierBps: 250,
      tierLabel: 'Premium S2S / Studio (2.5x)',
      defaultVoiceId: 'rachel-flash-v2.5',
      supportsStreaming: true
    },
    {
      id: 'sandbox',
      label: 'TalkNex Sandbox Voice',
      category: 'TTS',
      languages: ['hi-IN', 'gu-IN', 'en-IN'],
      creditMultiplierBps: 100,
      tierLabel: 'Standard (1.0x)',
      defaultVoiceId: 'sandbox-swara',
      supportsStreaming: true
    }
  ]
};

export function resolveAgentCreditMultiplierBps(
  llmProvider: string,
  ttsProvider: string
): 100 | 160 | 250 {
  const llmSpec = VOICE_PROVIDER_CATALOG.llm.find((item) => item.id === llmProvider);
  const ttsSpec = VOICE_PROVIDER_CATALOG.tts.find((item) => item.id === ttsProvider);
  const maxBps = Math.max(
    llmSpec?.creditMultiplierBps ?? 100,
    ttsSpec?.creditMultiplierBps ?? 100
  );
  if (maxBps >= 250) return 250;
  if (maxBps >= 160) return 160;
  return 100;
}
