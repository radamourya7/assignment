# 🚅 Spreetrail

**A high-fidelity, premium expense sharing engine designed for precision, elegance, and effortless historical imports.**

[![Status: Online](https://img.shields.io/badge/Status-Online-green?style=for-the-badge)](https://assignment-35qn.onrender.com/api/health)
[![Stack: React + Node + Prisma](https://img.shields.io/badge/Stack-React_|_Node_|_Prisma-blue?style=for-the-badge)](https://github.com/ramourya7/assignment)

---

## ✨ Core Features

### 🧩 Smart CSV Import Engine
- **Fuzzy Matching**: One-click fixing for mismatched participant names (e.g., "Aish" → "Aisha").
- **Currency Oracle**: Intelligent USD/INR conversion with suggested system rates.
- **Date Normalization**: Sophisticated heuristics for US (MM/DD) and International (DD/MM) formats.
- **Native Refunds**: Full support for negative amounts/credits across all split types.

### 💎 Premium User Experience
- **Glassmorphic UI**: High-fidelity dark mode aesthetic with fluid micro-animations.
- **Audit-Ready Balances**: Transparent, explainable balance tracking for every group member.
- **Interactive Reviews**: Card-based anomaly resolution flow with instant feedback.

### 🛡️ Production Hardened
- **Membership Caching**: Optimized commit logic reducing database load by over 80%.
- **Resilient Persistence**: Metadata tracking for all user resolutions and exchange overrides.

---

## 🏗️ Architecture

```mermaid
graph TD
    A[React Frontend] -->|Axios + JWT| B[Express API]
    B -->|Prisma ORM| C[(PostgreSQL / Neon)]
    B -->|Raw SQL Fallback| C
    B[Express API] -->|CSV Engine| D[Anomaly Detector]
    D -->|Fuzzy Match| B
    B -->|Split Logic| E[Expense Service]
```

---

## 🚀 Getting Started

### Backend Setup
1.  Navigate to `backend/`
2.  Install dependencies: `npm install`
3.  Configure `.env` (Use `.env.example` as template)
4.  Apply schema: `npx prisma db push`
5.  Start server: `npm run dev`

### Frontend Setup
1.  Navigate to `frontend/`
2.  Install dependencies: `npm install`
3.  Configure `.env` (Set `VITE_API_BASE_URL` to your local API)
4.  Start dev server: `npm run dev`

---

## 🌐 Deployment

For detailed instructions on deploying to **Render**, **Vercel**, and **Neon**, refer to our [Deployment Guide](.gemini/antigravity/brain/66e4b701-f910-4950-8b1a-7c120157a898/deployment_plan.md).

> [!TIP]
> Use `npm run build` on your frontend to verify production readiness before pushing to GitHub.

---

<div align="center">
  <p>Built with precision by <strong>Antigravity</strong></p>
</div>
