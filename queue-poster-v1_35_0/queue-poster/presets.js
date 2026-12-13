const PRESETS={
 groq:{env:'GROQ_API_KEY',n:'Groq',note:'Free, no card. ~30 req/min on small models',url:'https://api.groq.com/openai/v1',model:'llama-3.1-8b-instant'},
 cerebras:{env:'CEREBRAS_API_KEY',n:'Cerebras',note:'Free, no card. ~1M tokens/day, 5 req/min',url:'https://api.cerebras.ai/v1',model:'gpt-oss-120b'},
 gemini:{env:'GEMINI_API_KEY',n:'Google Gemini',note:'Free tier from AI Studio, no card',url:'https://generativelanguage.googleapis.com/v1beta/openai',model:'gemini-2.5-flash'},
 openrouter:{env:'OPENROUTER_API_KEY',n:'OpenRouter',note:'Free ":free" models. ~20 req/min, 50/day',url:'https://openrouter.ai/api/v1',model:'meta-llama/llama-3.3-70b-instruct:free'},
 mistral:{env:'MISTRAL_API_KEY',n:'Mistral',note:'Free Experiment tier, phone verification',url:'https://api.mistral.ai/v1',model:'mistral-small-latest'},
 github:{env:'GITHUB_TOKEN',n:'GitHub Models',note:'Free with a GitHub token, low limits',url:'https://models.github.ai/inference',model:'openai/gpt-4o-mini'},
 cloudflare:{env:'CLOUDFLARE_API_KEY',n:'Cloudflare Workers AI',note:'Free daily allowance. Put your account ID in the URL',url:'https://api.cloudflare.com/client/v4/accounts/YOUR_ACCOUNT_ID/ai/v1',model:'@cf/meta/llama-3.1-8b-instruct'},
 ollama:{n:'Ollama (local)',note:'Unlimited, on your PC. Start with OLLAMA_ORIGINS=chrome-extension://*',url:'http://localhost:11434/v1',model:'llama3.2',nokey:1},
 anthropic:{env:'ANTHROPIC_API_KEY',n:'Anthropic Claude',note:'Paid',url:'https://api.anthropic.com/v1',model:'claude-sonnet-5-5',fmt:'anthropic'},
 custom:{env:'CUSTOM_API_KEY',n:'Custom (OpenAI-compatible)',note:'Any endpoint with /chat/completions',url:'',model:''}};
