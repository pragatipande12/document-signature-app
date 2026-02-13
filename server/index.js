require("dotenv").config();

const express = require("express");
const cors = require("cors");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const fs = require("fs");
const path = require("path");
const fetch = require("node-fetch");

const supabase = require("./config/supabase");
const authMiddleware = require("./middleware/authMiddleware");
const upload = require("./config/multer");

const app = express();

// middleware
app.use(cors());
app.use(express.json());

/* ------------------ TEST ROUTE ------------------ */
app.get("/", (req, res) => {
  res.send("Document Signature API running");
});

/* ------------------ REGISTER ------------------ */
app.post("/register", async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (!name || !email || !password)
      return res.status(400).json({ error: "All fields required" });

    const hashedPassword = await bcrypt.hash(password, 10);

    const { data, error } = await supabase
      .from("users")
      .insert([{ name, email, password: hashedPassword }])
      .select();

    if (error) return res.status(500).json({ error: error.message });

    res.json({ message: "User registered", user: data[0] });
  } catch (err) {
    res.status(500).json({ error: "Server error" });
  }
});

/* ------------------ LOGIN ------------------ */
app.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    const { data: user, error } = await supabase
      .from("users")
      .select("*")
      .eq("email", email)
      .single();

    if (error || !user)
      return res.status(401).json({ error: "Invalid credentials" });

    const valid = await bcrypt.compare(password, user.password);

    if (!valid)
      return res.status(401).json({ error: "Invalid credentials" });

    const token = jwt.sign(
      { id: user.id, email: user.email },
      process.env.JWT_SECRET,
      { expiresIn: "2h" }
    );

    res.json({
      message: "Login successful",
      token,
      user: { id: user.id, name: user.name, email: user.email },
    });
  } catch (err) {
    res.status(500).json({ error: "Server error" });
  }
});

/* ------------------ PROTECTED TEST ------------------ */
app.get("/protected", authMiddleware, (req, res) => {
  res.json({ message: "You accessed a protected route", user: req.user });
});

/* ------------------ LIST DOCUMENTS ------------------ */
app.get("/documents", authMiddleware, async (req, res) => {
  try {
    const { data, error } = await supabase
      .from("documents")
      .select("*")
      .eq("owner_id", req.user.id)
      .order("created_at", { ascending: false });

    if (error) return res.status(500).json({ error: error.message });

    res.json(data);
  } catch {
    res.status(500).json({ error: "Failed to fetch documents" });
  }
});

/* ------------------ UPLOAD DOCUMENT ------------------ */
app.post("/upload", authMiddleware, upload.single("document"), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: "No file uploaded" });

    const fileBuffer = fs.readFileSync(req.file.path);
    const storagePath = `${req.user.id}/${req.file.filename}`;

    const { error } = await supabase.storage
      .from("documents")
      .upload(storagePath, fileBuffer, {
        contentType: "application/pdf",
      });

    if (error) return res.status(500).json({ error: error.message });

    // delete local temp file
    const fullPath = path.join(__dirname, req.file.path);
    fs.unlinkSync(fullPath);

    // save metadata
    await supabase.from("documents").insert([
      {
        owner_id: req.user.id,
        title: req.file.originalname,
        file_path: storagePath,
        status: "pending",
      },
    ]);

    res.json({ message: "File uploaded to cloud storage", storagePath });
  } catch (err) {
    res.status(500).json({ error: "Upload failed" });
  }
});

/* ------------------ VIEW DOCUMENT (FIXED) ------------------ */
app.get("/documents/:id/view", authMiddleware, async (req, res) => {
  try {
    const docId = req.params.id;

    // get doc record
    const { data: doc, error } = await supabase
      .from("documents")
      .select("*")
      .eq("id", docId)
      .single();

    if (error || !doc)
      return res.status(404).json({ error: "Document not found" });

    if (doc.owner_id !== req.user.id)
      return res.status(403).json({ error: "Unauthorized" });

    // signed URL
    const { data, error: urlError } = await supabase.storage
      .from("documents")
      .createSignedUrl(doc.file_path, 60);

    if (urlError)
      return res.status(500).json({ error: urlError.message });

    // fetch file from storage
    const fileResponse = await fetch(data.signedUrl);

    if (!fileResponse.ok)
      return res.status(500).json({ error: "Failed to fetch file" });

    // CRITICAL FIX: send proper PDF buffer
    const arrayBuffer = await fileResponse.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Length", buffer.length);

    res.send(buffer);
  } catch (err) {
    console.log(err);
    res.status(500).json({ error: "Failed to serve document" });
  }
});
const { PDFDocument, rgb } = require("pdf-lib");

// SIGN DOCUMENT
app.post("/documents/:id/sign", authMiddleware, async (req, res) => {
  try {
    const docId = req.params.id;
    const { signature } = req.body;

    if (!signature) {
      return res.status(400).json({ error: "Signature missing" });
    }

    // 1. Get document record
    const { data: doc, error } = await supabase
      .from("documents")
      .select("*")
      .eq("id", docId)
      .single();

    if (error || !doc)
      return res.status(404).json({ error: "Document not found" });

    if (doc.owner_id !== req.user.id)
      return res.status(403).json({ error: "Unauthorized" });

    // 2. Download original PDF from Supabase
    const { data: fileData, error: downloadError } = await supabase.storage
      .from("documents")
      .download(doc.file_path);

    if (downloadError)
      return res.status(500).json({ error: "Failed to download PDF" });

    const pdfBytes = await fileData.arrayBuffer();

    // 3. Load PDF
    const pdfDoc = await PDFDocument.load(pdfBytes);

    // 4. Convert signature image (base64 → png)
    const base64Data = signature.split(",")[1];
    const signatureImageBytes = Buffer.from(base64Data, "base64");

    const pngImage = await pdfDoc.embedPng(signatureImageBytes);

    // 5. Place signature on first page (temporary position)
    const pages = pdfDoc.getPages();
    const firstPage = pages[0];

    const { width, height } = firstPage.getSize();

    firstPage.drawImage(pngImage, {
      x: width - 250,
      y: 80,
      width: 200,
      height: 80,
    });

    // 6. Save new PDF
    const signedPdfBytes = await pdfDoc.save();

    const signedPath = `${req.user.id}/signed-${Date.now()}.pdf`;

    const { error: uploadError } = await supabase.storage
      .from("documents")
      .upload(signedPath, signedPdfBytes, {
        contentType: "application/pdf",
        upsert: true,
      });

    if (uploadError)
      return res.status(500).json({ error: "Failed to upload signed PDF" });

    // 7. Update DB status
    await supabase
      .from("documents")
      .update({
        file_path: signedPath,
        status: "signed",
      })
      .eq("id", docId);
    // 8. Write audit log
await supabase.from("audit_logs").insert([
  {
    document_id: docId,
    user_id: req.user.id,
    action: "SIGNED",
    ip_address: req.ip,
  },
]);

    res.json({ message: "Document signed successfully" });
  } catch (err) {
    console.log(err);
    res.status(500).json({ error: "Signing failed" });
  }
});
// GET AUDIT HISTORY
app.get("/documents/:id/audit", authMiddleware, async (req, res) => {
  try {
    const docId = req.params.id;

    const { data, error } = await supabase
      .from("audit_logs")
      .select("*")
      .eq("document_id", docId)
      .order("created_at", { ascending: false });

    if (error) return res.status(500).json({ error: error.message });

    res.json(data);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch audit logs" });
  }
});
// GET PUBLIC SIGN LINK
app.get("/documents/:id/share", authMiddleware, async (req, res) => {
  try {
    const docId = req.params.id;

    // get document
    const { data: doc, error } = await supabase
      .from("documents")
      .select("id, signing_token, owner_id")
      .eq("id", docId)
      .single();

    if (error || !doc)
      return res.status(404).json({ error: "Document not found" });

    // only owner can share
    if (doc.owner_id !== req.user.id)
      return res.status(403).json({ error: "Unauthorized" });

    // create public URL
    const publicLink = `http://localhost:5173/sign/${doc.signing_token}`;

    res.json({ link: publicLink });

  } catch (err) {
    res.status(500).json({ error: "Failed to generate link" });
  }
});
// PUBLIC: GET DOCUMENT BY SIGN TOKEN
app.get("/public/:token", async (req, res) => {
  try {
    const token = req.params.token;

    // find document
    const { data: doc, error } = await supabase
      .from("documents")
      .select("*")
      .eq("signing_token", token)
      .single();

    if (error || !doc)
      return res.status(404).json({ error: "Invalid signing link" });

    // download file
    const { data: fileData, error: downloadError } = await supabase.storage
      .from("documents")
      .download(doc.file_path);

    if (downloadError)
      return res.status(500).json({ error: "Failed to fetch file" });

    const buffer = Buffer.from(await fileData.arrayBuffer());

    res.setHeader("Content-Type", "application/pdf");
    res.send(buffer);

  } catch (err) {
    res.status(500).json({ error: "Public access failed" });
  }
});
// PUBLIC SIGN DOCUMENT (no login required)
app.post("/public/:token/sign", async (req, res) => {
  try {
    const token = req.params.token;
    const { signature } = req.body;

    if (!signature)
      return res.status(400).json({ error: "Signature missing" });

    // 1. find document using token
    const { data: doc, error } = await supabase
      .from("documents")
      .select("*")
      .eq("signing_token", token)
      .single();

    if (error || !doc)
      return res.status(404).json({ error: "Invalid signing link" });

    // 2. download original PDF
    const { data: fileData, error: downloadError } = await supabase.storage
      .from("documents")
      .download(doc.file_path);

    if (downloadError)
      return res.status(500).json({ error: "Download failed" });

    const pdfBytes = await fileData.arrayBuffer();

    const { PDFDocument } = require("pdf-lib");
    const pdfDoc = await PDFDocument.load(pdfBytes);

    // 3. embed signature
    const base64Data = signature.split(",")[1];
    const signatureImageBytes = Buffer.from(base64Data, "base64");
    const pngImage = await pdfDoc.embedPng(signatureImageBytes);

    const page = pdfDoc.getPages()[0];
    const { width } = page.getSize();

    page.drawImage(pngImage, {
      x: width - 250,
      y: 80,
      width: 200,
      height: 80,
    });

    const signedPdfBytes = await pdfDoc.save();

    const signedPath = `public-signed-${Date.now()}.pdf`;

    // 4. upload signed pdf
    await supabase.storage
      .from("documents")
      .upload(signedPath, signedPdfBytes, {
        contentType: "application/pdf",
        upsert: true,
      });

    // 5. update document
    await supabase
      .from("documents")
      .update({
        file_path: signedPath,
        status: "signed",
      })
      .eq("id", doc.id);

    // 6. audit trail
    await supabase.from("audit_logs").insert([
      {
        document_id: doc.id,
        user_id: null,
        action: "PUBLIC_SIGNED",
        ip_address: req.ip,
      },
    ]);

    res.json({ message: "Document signed" });

  } catch (err) {
    console.log(err);
    res.status(500).json({ error: "Public signing failed" });
  }
});

/* ------------------ START SERVER ------------------ */
const PORT = 5000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
