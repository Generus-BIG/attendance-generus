process.env.VITE_SUPABASE_URL = 'http://127.0.0.1:54321'
process.env.VITE_SUPABASE_ANON_KEY = 'offline-test-key'
process.env.SUPABASE_URL = process.env.VITE_SUPABASE_URL
process.env.SUPABASE_ANON_KEY = process.env.VITE_SUPABASE_ANON_KEY

delete process.env.ASSISTANT_DATABASE_URL
delete process.env.AZURE_OPENAI_ENDPOINT
delete process.env.AZURE_OPENAI_API_KEY
delete process.env.AZURE_OPENAI_API_VERSION
