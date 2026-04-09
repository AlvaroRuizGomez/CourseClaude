# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**UIGen** — An AI-powered React component generator with live preview. Users describe components in a chat, Claude generates code into a virtual file system, and the result is rendered in an iframe preview.

## Commands

```bash
# Initial setup (install deps + generate Prisma client + run migrations)
npm run setup

# Development server (uses Turbopack)
npm run dev

# Build for production
npm run build

# Lint
npm run lint

# Run all tests
npm test

# Run a single test file
npx vitest run src/components/chat/__tests__/ChatInterface.test.tsx
```

## Environment

- `ANTHROPIC_API_KEY` — optional; if absent, a mock provider returns static code instead of calling Claude
- `JWT_SECRET` — optional; defaults to `"development-secret-key"` in development

## Architecture

### Data Flow

1. User types a message → `ChatContext` calls `/api/chat` via Vercel AI SDK's `useChat`
2. API route streams a response using `streamText` with two tools: `str_replace_editor` and `file_manager`
3. Tool calls arrive on the client; `FileSystemContext.handleToolCall` applies them to the in-memory `VirtualFileSystem`
4. `refreshTrigger` increments → `PreviewFrame` re-runs `createImportMap` + `createPreviewHTML` → iframe `srcdoc` is updated

### Virtual File System (`src/lib/file-system.ts`)

All generated code lives in memory — nothing is written to disk. `VirtualFileSystem` is the core class. It is serialized as `Record<string, FileNode>` when sent to the API and persisted to the database (as JSON in `Project.data`).

### Preview Pipeline (`src/lib/transform/jsx-transformer.ts`)

`createImportMap` transforms each JSX/TSX file with Babel Standalone → blob URLs, builds an ES module import map, and resolves third-party packages via `esm.sh`. `createPreviewHTML` injects the import map into a full HTML document rendered in a sandboxed iframe. Tailwind CSS is loaded from CDN inside the iframe.

### AI Tools

- `str_replace_editor` (`src/lib/tools/str-replace.ts`) — view/create/str_replace/insert operations on `VirtualFileSystem`
- `file_manager` (`src/lib/tools/file-manager.ts`) — rename/delete operations

### Persistence

- **Anonymous users**: work is tracked in `localStorage` via `src/lib/anon-work-tracker.ts`
- **Authenticated users**: messages + file system are saved to `Project.messages` / `Project.data` (both stored as JSON strings in SQLite via Prisma)
- Session auth uses JWT stored in an httpOnly cookie (`src/lib/auth.ts`); no third-party auth library

### Context Providers

Two React contexts wrap the app:
- `FileSystemProvider` (`src/lib/contexts/file-system-context.tsx`) — owns the `VirtualFileSystem` instance and exposes CRUD operations + `handleToolCall`
- `ChatProvider` (`src/lib/contexts/chat-context.tsx`) — wraps `useAIChat`, passes serialized file system on every request, routes tool calls to `FileSystemProvider`

### Database

The database schema is defined in `prisma/schema.prisma`. Reference it anytime you need to understand the structure of data stored in the database.

Prisma with SQLite (`prisma/dev.db`). Two models: `User` (email + bcrypt password) and `Project` (stores `messages` and `data` as JSON strings). Generated client is output to `src/generated/prisma`.

After schema changes:
```bash
npx prisma migrate dev --name <migration-name>
npx prisma generate
```

### Key Paths

| Path | Purpose |
|---|---|
| `src/app/api/chat/route.ts` | AI streaming endpoint |
| `src/lib/file-system.ts` | In-memory VFS implementation |
| `src/lib/transform/jsx-transformer.ts` | Babel transform + import map + preview HTML |
| `src/lib/contexts/` | FileSystem and Chat React contexts |
| `src/lib/tools/` | AI tool definitions (str_replace_editor, file_manager) |
| `src/lib/prompts/generation.tsx` | System prompt for component generation |
| `src/components/preview/PreviewFrame.tsx` | Iframe-based live preview |
| `prisma/schema.prisma` | Database schema |

## Testing

Tests use Vitest + jsdom + React Testing Library. Test files live in `__tests__/` directories adjacent to the code they test.
