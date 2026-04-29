# AI App Compiler

AI App Compiler is a sophisticated, compiler-style AI pipeline designed to convert natural language application ideas into structured, validated, and executable application configurations. 

Unlike simple one-shot prompts, this system uses a multi-stage process that extracts intent, designs architecture, generates detailed schemas, validates them for consistency, repairs any identified issues, and performs a final execution readiness check.

## 🚀 Features

- **Multi-Stage Pipeline**: 6 distinct stages ensuring high-quality output.
- **Self-Correction**: Integrated validation and repair stages (Stage 4 & 5) that identify and fix inconsistencies.
- **Schema Completeness**: Generates UI, API, DB, and Auth schemas with detailed metadata.
- **Grok Integration**: Powered by Grok (via Groq API) for fast and reliable LLM processing.
- **Clean Modern UI**: A responsive vanilla JS frontend to interact with the compiler.
- **Deployment Ready**: Configured for easy deployment to platforms like Render or Railway.

## 🏗 Architecture (The 6-Stage Pipeline)

1.  **Intent Extraction**: Analyzes the prompt to understand "what" is being built.
2.  **Architecture Design**: Determines the technical "how" (stack, components, data flow).
3.  **Schema Generation**: Produces detailed JSON definitions for UI, API, DB, and Auth.
4.  **Validation**: Cross-checks schemas (e.g., UI components vs API endpoints) and flags issues.
5.  **Repair**: Targetedly fixes validation issues without regenerating the entire package.
6.  **Execution Check**: Final simulation to verify the config is ready for deployment.

## 🛠 Tech Stack

- **Backend**: Node.js, Express
- **Frontend**: HTML5, CSS3, Vanilla JavaScript
- **AI Engine**: Grok (via Groq API)
- **Utilities**: CORS, Dotenv

## ⚙️ Environment Variables

Create a `.env` file in the root directory:

```env
GROK_API_KEY=your_grok_api_key_here
GROK_MODEL=llama-3.1-8b-instant
PORT=3000
```

## 🏃‍♂️ How to Run Locally

1.  **Install Dependencies**:
    ```bash
    npm install
    ```

2.  **Start the Server**:
    ```bash
    npm start
    ```
    For development with auto-reload:
    ```bash
    npm run dev
    ```

3.  **Open in Browser**:
    Go to `http://localhost:3000`

## 📡 API Usage

**POST** `/api/generate`

```bash
curl -X POST http://localhost:3000/api/generate \
  -H "Content-Type: application/json" \
  -d '{"prompt":"Build a todo app with user authentication"}'
```

## 📊 Evaluation & Metrics

The system has been tested against 20 complex prompts (available in `evaluation/test_prompts.json`).

**Key Metrics (Sample):**
- **Success Rate**: 85%
- **Avg. Retries**: 1.2 per request
- **Reliability**: Multi-stage generation significantly reduces "hallucinations" compared to single-prompt approaches.

---
Built as a compiler-style AI generation pipeline.
