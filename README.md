\# Document Signature App



A full-stack digital document signing platform inspired by DocuSign and Adobe Sign.



This application allows users to upload PDFs, share secure signing links, capture handwritten signatures, and generate legally traceable signed documents with an audit trail.



\---



\## Features



\- JWT Authentication

\- Secure PDF Upload (private storage)

\- Document Dashboard

\- PDF Viewer

\- Handwritten Signature Capture

\- Server-Side PDF Signing (pdf-lib)

\- Public Signing Links (no account required)

\- Audit Trail (IP + timestamp)

\- Status lifecycle (Pending → Signed)



\---



\## Tech Stack



\### Frontend

\- React (Vite)

\- TypeScript

\- TailwindCSS



\### Backend

\- Node.js

\- Express

\- Supabase (Database + Storage)

\- pdf-lib



\---



\## How it Works



1\. User uploads a document

2\. Generates a shareable signing link

3\. Recipient opens link and signs

4\. Server embeds signature into PDF

5\. Signed document saved

6\. Audit trail recorded



\---



\## Running Locally



\### Backend



cd server

npm install

npm run dev





Create `.env`:



SUPABASE\_URL=your\_url

SUPABASE\_SERVICE\_KEY=your\_service\_key

JWT\_SECRET=your\_secret

PORT=5000





\### Frontend



cd client

npm install

npm run dev





\---



\## Project Purpose



This project demonstrates a production-style SaaS workflow including authentication, document security, tokenized access, and auditability.



