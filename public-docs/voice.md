---
title: Voice
description: Configure local-first ONNX or OpenAI speech models for dictation and hands-free voice mode in Paseo.
nav: Voice
order: 16
category: Features
---

# Voice

Paseo includes built-in voice support for dictating prompts into the composer and holding hands-free voice mode conversations with your coding environment.

Voice is local-first. You can run speech recognition and synthesis completely on your own machine with local ONNX models, or configure OpenAI (or any OpenAI-compatible endpoint) per site. For voice mode reasoning and orchestration, Paseo reuses any agent provider already installed and authenticated on your host.

## How voice works

- **Speech I/O:** dictation speech-to-text (`features.dictation.stt`), voice mode listening (`features.voiceMode.stt`), and voice mode speaking (`features.voiceMode.tts`) each choose `local` or `openai` independently.
- **Local speech runtime:** ONNX models executed on CPU by default.
- **Voice LLM orchestration:** a hidden agent session backed by your configured provider (`features.voiceMode.llm.provider` or `PASEO_VOICE_LLM_PROVIDER`), which accepts any valid configured provider ID on the host.
- **Voice output tool:** agents can also speak responses through the [`speak`](/docs/reference/mcp#speak) MCP tool.

Dictation is enabled by default. Voice mode stays off until you turn it on in **Settings → Host → Voice** or set `features.voiceMode.enabled` to `true`.

## Local speech

Local speech defaults to `parakeet-tdt-0.6b-v2-int8` for speech-to-text and `kokoro-en-v0_19` (`speakerId: 0`) for text-to-speech.

Missing models for enabled features download automatically at daemon startup into `$PASEO_HOME/models/local-speech`. Only missing files are downloaded. Open **Settings → Host → Voice** to inspect each local model's size and language coverage, or to download and delete models manually.

### Local STT models and language support

| Model ID                                | Languages                                                                                                                                                                                                                                                                                  |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Model ID                                | Languages                                                                                                                                                                                                                                                                                  |
| -------------------------------------   | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `parakeet-tdt-0.6b-v2-int8`             | English only (default). Includes punctuation and capitalization.                                                                                                                                                                                                                           |
| `parakeet-tdt-0.6b-v3-int8`             | 25 European languages, auto-detected: Bulgarian, Croatian, Czech, Danish, Dutch, English, Estonian, Finnish, French, German, Greek, Hungarian, Italian, Latvian, Lithuanian, Maltese, Polish, Portuguese, Romanian, Russian, Slovak, Slovenian, Spanish, Swedish, Ukrainian.               |
| `whisper-base`                          | 99 languages.                                                                                                                                                                                                                                                                              |
| `vietnote-zipformer-78m-streaming-int8` | Vietnamese–English code-switching; selected by `language: "vi"` with local dictation. Paseo downloads the model in the background when the daemon starts; partial text refreshes while audio arrives.                                                                                      |

The `language` field is passed to speech-to-text sessions for both providers. Local recognizers detect the spoken language themselves; setting `language` does not expand a model's supported languages, except for Vietnamese (below). Leave `features.dictation.stt.language` unset for automatic detection. When `features.voiceMode.stt.language` is omitted, Paseo uses the dictation language before falling back to `en`.

To use Vietnamese local dictation, set `features.dictation.stt.language` to `vi`. If the local provider is enabled for dictation, Paseo downloads the Vietnamese model in the background at daemon startup and reports readiness while it is downloading. Other languages keep the configured local model. Parakeet v3 detects its supported European languages automatically. The `language` field also applies to OpenAI STT.

Default local configuration in `config.json`:

```json
{
  "version": 1,
  "features": {
    "dictation": {
      "stt": { "provider": "local", "model": "parakeet-tdt-0.6b-v2-int8" }
    },
    "voiceMode": {
      "llm": { "provider": "claude", "model": "haiku" },
      "stt": { "provider": "local", "model": "parakeet-tdt-0.6b-v2-int8" },
      "tts": { "provider": "local", "model": "kokoro-en-v0_19", "speakerId": 0 }
    }
  },
  "providers": {
    "local": {
      "modelsDir": "~/.paseo/models/local-speech"
    }
  }
}
```

For multilingual local dictation, select a multilingual model such as `parakeet-tdt-0.6b-v3-int8` or `whisper-base`:

```json
{
  "version": 1,
  "features": {
    "dictation": {
      "stt": { "provider": "local", "model": "parakeet-tdt-0.6b-v3-int8" }
    }
  }
}
```

Local Vietnamese dictation uses the streaming INT8 model from [Kaisye/VietNote-Zipformer-78M-Streaming](https://huggingface.co/Kaisye/VietNote-Zipformer-78M-Streaming) (78M Zipformer transducer, Vietnamese–English code-switching, ~83 MB), downloaded at runtime. The model is published under `CC BY-NC-SA 4.0`; this implementation does not bundle or redistribute the model. Based on [VietNote ASR](https://github.com/kaisye/vietnote-asr) — keep its NOTICE and LICENSE with any derived weights. Keep this setup for non-commercial internal use, and obtain the appropriate permission or license before commercial deployment or redistribution.

For either STT provider, set `features.dictation.stt.language` for dictation and `features.voiceMode.stt.language` for voice mode. If voice language is omitted, Paseo uses the dictation language before falling back to `en`. The voice-mode `language` field applies to OpenAI STT. Local voice-mode STT continues using its configured model.

## OpenAI speech

Set `provider` to `openai` and configure credentials inline at each site that uses it. Dictation, voice mode listening, and voice mode speaking each own their own `apiKey`, `baseUrl`, and `model`:

```json
{
  "version": 1,
  "features": {
    "dictation": {
      "stt": {
        "provider": "openai",
        "apiKey": "sk-...",
        "model": "gpt-4o-mini-transcribe"
      }
    },
    "voiceMode": {
      "enabled": true,
      "stt": {
        "provider": "openai",
        "apiKey": "sk-...",
        "baseUrl": "https://api.openai.com/v1",
        "model": "gpt-4o-transcribe",
        "language": "en"
      },
      "tts": {
        "provider": "openai",
        "apiKey": "sk-...",
        "model": "tts-1",
        "voice": "alloy"
      }
    }
  }
}
```

| Provider | Speech-to-text fields                                           | Text-to-speech fields                 |
| -------- | --------------------------------------------------------------- | ------------------------------------- |
| `local`  | `model`, `language`                                             | `model`, `speakerId`, `speed`         |
| `openai` | `apiKey`, `baseUrl`, `model`, `language`, `confidenceThreshold` | `apiKey`, `baseUrl`, `model`, `voice` |

Fields other than `provider` are optional; omit `model` to use the provider's default. OpenAI `model` and `voice` fields accept custom IDs for OpenAI-compatible servers. Saved API keys are write-only in the app.

A saved inline `apiKey` or `baseUrl` takes precedence over environment variables. Without saved inline values, speech-to-text checks `OPENAI_STT_API_KEY` and `OPENAI_STT_BASE_URL`, text-to-speech checks `OPENAI_TTS_API_KEY` and `OPENAI_TTS_BASE_URL`, and both fall back to `OPENAI_API_KEY` and `OPENAI_BASE_URL`. These credentials apply only to Paseo speech traffic.

Legacy `providers.openai` settings load automatically into OpenAI sites that lack inline values and migrate to the inline shape on the next save. A legacy key with no OpenAI site to receive it is dropped with a warning.

Under the configured OpenAI `baseUrl`, Paseo calls:

- Dictation STT: `/v1/audio/transcriptions`
- Voice mode STT: `/v1/audio/transcriptions`
- Voice mode TTS: `/v1/audio/speech`

## Transcription prompt

With the OpenAI provider (including compatible servers), Paseo sends no transcription prompt by default. Whisper-family models treat `prompt` as transcript context, so instruction text can distort output or bias the detected language. Omitting it does not prevent every hallucination on silence or background noise.

To bias OpenAI dictation toward project vocabulary, export `PASEO_DICTATION_TRANSCRIPTION_PROMPT` before starting the daemon from that shell. An empty or whitespace-only value is treated as unset. Local providers ignore this variable, and voice mode never sends a prompt.

```bash
export PASEO_DICTATION_TRANSCRIPTION_PROMPT="Vocabulary: Paseo, TypeScript."
```

## Live reload and environment overrides

Changes to `features.dictation.*` and `features.voiceMode.*` apply live when you save in **Settings → Host → Voice** or run `paseo reload`, unless a deployment environment variable overrides that path. Changing `providers.local.modelsDir` requires `paseo daemon restart`.

`PASEO_VOICE_LLM_PROVIDER` accepts any valid provider ID configured on the host, including built-in and custom providers. `PASEO_DICTATION_LANGUAGE=vi` selects the local Vietnamese model when dictation uses local STT. `PASEO_VOICE_LANGUAGE` falls back to `PASEO_DICTATION_LANGUAGE` when unset and applies to OpenAI STT; local voice-mode STT continues using its configured model. `PASEO_VOICE_LOCAL_TTS_SPEAKER_ID` and `PASEO_VOICE_LOCAL_TTS_SPEED` tune local voice TTS. For the complete list of speech and voice environment variables, see [Environment variables](/docs/reference/configuration#environment-variables).

## Operational notes

Voice mode can launch and control agent sessions. Treat spoken prompts with the same care as typed agent instructions, especially when referencing working directories or destructive operations.
