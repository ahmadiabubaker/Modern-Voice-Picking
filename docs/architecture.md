# Modern Voice Picking — Architecture Document

## Overview

This prototype demonstrates a browser-based voice-guided warehouse picking workflow. A picker receives spoken instructions (where to go, what to pick, how many), confirms actions by voice, and moves through tasks hands-free.

## Problem Statement

Warehouse pickers currently rely on paper pick lists or handheld RF scanners. Both require the picker to stop, look at a screen or sheet, read the next task, then resume walking. This costs time on every pick and introduces errors when pickers misread locations or quantities.

Voice-directed picking solves this by speaking instructions into the picker's ear and accepting spoken confirmations. The picker's hands stay free to handle product, and their eyes stay on the shelves instead of a screen.

Legacy voice systems (like Lucas/Honeywell Vocollect) work but feel rigid — fixed prompts, exact keyword responses, no variation. This prototype shows what a more natural, modern voice experience looks like while keeping the workflow exact and controlled.

## System Architecture

```
┌─────────────────────────────────────────────┐
│              Browser (Chrome)                │
│                                             │
│  ┌────────────┐  ┌──────────┐  ┌─────────┐ │
│  │ Voice I/O  │  │  State   │  │   UI    │ │
│  │ Engine     │◄─┤ Machine  │─►│ Renderer│ │
│  │            │  │          │  │         │ │
│  │ STT + TTS  │  │ Workflow │  │ Display │ │
│  └────────────┘  └────┬─────┘  └─────────┘ │
│                       │ HTTP                 │
└───────────────────────┼─────────────────────┘
                        │
                        ▼
┌───────────────────────────────────────────────┐
│              FastAPI Backend                   │
│                                               │
│  ┌────────────┐  ┌─────────────────────────┐ │
│  │ REST API   │  │ WMS Adapter (Interface)  │ │
│  │            │──│                          │ │
│  │ /api/tasks │  │  MockWMSAdapter (now)    │ │
│  │ /api/...   │  │  RealWMSAdapter (future) │ │
│  └────────────┘  └─────────────────────────┘ │
└───────────────────────────────────────────────┘
```

## Key Design Decisions

### 1. Client-Side State Machine

The picking workflow state machine runs in the browser, not the server. This gives sub-200ms voice response times and allows the picker to continue working through brief network interruptions. The server validates and records, but doesn't drive the workflow.

### 2. Pluggable Voice Engine

The voice engine is an interface with swappable implementations:
- **WebSpeechEngine** (current) — uses browser-native Web Speech API, zero cost, zero setup
- **ElevenLabsEngine** (future) — uses ElevenLabs API for natural-sounding voice

The state machine and UI talk only to the interface, so switching voice providers requires no workflow changes.

### 3. WMS Adapter Pattern

The backend uses an adapter pattern for warehouse management system integration:

```python
class WMSAdapter(Protocol):
    async def get_pick_tasks(self, picker_id: str) -> list[PickTask]
    async def confirm_pick(self, task_id: str, qty_picked: int) -> ConfirmResult
    async def report_exception(self, task_id: str, exception: Exception) -> None
```

The prototype ships with `MockWMSAdapter` (in-memory, loads from JSON fixtures). For production, implement the same interface against the real WMS:

- **SAP EWM** → call SAP's warehouse task RFC/REST APIs
- **Manhattan WMS** → integrate with Manhattan's task management APIs
- **Oracle WMS** → use Oracle's warehouse task web services
- **Medusa's existing system** → wrap Medusa's current Lucas/WMS integration

The frontend and state machine remain completely unchanged.

## Connecting to a Real WMS

### Integration Points

| Prototype Endpoint | WMS Equivalent |
|---|---|
| `GET /api/tasks` | Query open pick tasks assigned to this picker |
| `POST /api/tasks/{id}/start` | Lock/claim the task in the WMS |
| `POST /api/tasks/{id}/confirm` | Report pick completion + quantity |
| `POST /api/tasks/{id}/exception` | Report short pick, damage, or other exception |
| `POST /api/tasks/{id}/skip` | Release/defer the task back to the pool |

### What Changes for Production

1. **Authentication** — add picker login (badge scan or voice PIN)
2. **Real-time task assignment** — WMS pushes tasks instead of static list
3. **Inventory validation** — WMS confirms location/item match before confirming pick
4. **Carton management** — track which carton the pick goes into
5. **Replenishment triggers** — short picks trigger replenishment workflows in the WMS
6. **Audit trail** — every voice interaction logged with timestamps

### What Does NOT Change

- The state machine workflow
- The voice engine and speech processing
- The UI layout and picker experience
- The prompt templates and input parsing

This is the key architectural benefit: the picker experience is decoupled from the backend system.

## Data Flow — Single Pick Task

```
1. Picker says "ready"
2. Frontend fetches GET /api/tasks/current
3. Backend returns next task (location + item + quantity)
4. Frontend speaks: "Head to aisle B, bay 14, shelf 2"
5. Picker walks there, reads check digit, says "47"
6. Frontend sends POST /api/tasks/T-004/confirm {check_digit: "47"}
7. Backend validates check digit against location data → {valid: true}
8. Frontend speaks: "Pick 4 units of Canned Black Beans"
9. Picker picks items, says "4"
10. Frontend sends POST /api/tasks/T-004/confirm {qty_picked: 4}
11. Backend marks task complete, returns next task
12. Cycle repeats
```

## Technology Stack

| Component | Technology | Rationale |
|---|---|---|
| Backend | Python + FastAPI | Simple for interns, auto-generates API docs |
| Frontend | Vanilla JS + CSS | No build step, runs directly in browser |
| Voice STT | Web Speech API | Free, low latency, good accuracy for constrained vocab |
| Voice TTS | Web Speech API | Free, instant, adequate for prototype |
| Data | JSON fixtures | No database needed for prototype |

## Hardware Requirements

For a real warehouse deployment:
- **Headset with boom mic** — isolates voice from warehouse noise (Vocollect SRX2/SRX3 or consumer Bluetooth headset for demo)
- **Android tablet or rugged device** — runs Chrome, mounted on pick cart or worn on arm
- **WiFi coverage** — warehouse floor needs reliable connectivity

## Limitations of This Prototype

- No authentication or multi-picker support
- No persistent storage (resets on server restart)
- Web Speech API requires Chrome and internet connection
- No route optimization (tasks sorted by simple sequence)
- No carton/pallet management
- No integration with physical systems (label printers, conveyors)

These are all solvable in production without changing the core voice interaction pattern.
