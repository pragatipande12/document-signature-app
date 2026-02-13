import { useState, useEffect } from "react";
import API from "./api/api";
import SignaturePad from "./SignaturePad";

function App() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [loggedIn, setLoggedIn] = useState(false);

  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [selectedDocUrl, setSelectedDocUrl] = useState<string | null>(null);
  const [signature, setSignature] = useState<string | null>(null);

  const [documents, setDocuments] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);

  // ---------------- TOKEN CHECK ----------------
  useEffect(() => {
    const token = localStorage.getItem("token");
    if (token) {
      setLoggedIn(true);
      fetchDocuments();
    }
  }, []);

  // ---------------- LOGIN ----------------
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await API.post("/login", { email, password });
      localStorage.setItem("token", res.data.token);
      setLoggedIn(true);
      setMessage("");
      fetchDocuments();
    } catch {
      setMessage("Login failed");
    }
  };

  // ---------------- LOGOUT ----------------
  const handleLogout = () => {
    localStorage.removeItem("token");
    setLoggedIn(false);
    setSelectedDocId(null);
    setSelectedDocUrl(null);
    setSignature(null);
    setAuditLogs([]);
  };

  // ---------------- FETCH DOCUMENTS ----------------
  const fetchDocuments = async () => {
    try {
      const res = await API.get("/documents");
      setDocuments(res.data);
    } catch {
      console.log("Failed to fetch documents");
    }
  };

  // ---------------- UPLOAD ----------------
  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const formData = new FormData();
    formData.append("document", file);

    try {
      await API.post("/upload", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      alert("Upload successful");
      fetchDocuments();
    } catch {
      alert("Upload failed");
    }
  };

  // ---------------- OPEN DOCUMENT ----------------
  const openDocument = async (id: string) => {
    try {
      setSelectedDocId(id);
      setSignature(null);

      // load PDF
      const res = await API.get(`/documents/${id}/view`, {
        responseType: "blob",
      });

      const file = new Blob([res.data], { type: "application/pdf" });
      const fileURL = URL.createObjectURL(file);
      setSelectedDocUrl(fileURL);

      // load audit history
      const auditRes = await API.get(`/documents/${id}/audit`);
      setAuditLogs(auditRes.data);

    } catch (err) {
      alert("Failed to open document");
      console.log(err);
    }
  };

  // ---------------- SIGN DOCUMENT ----------------
  const handleSignatureSave = async (dataUrl: string) => {
    try {
      if (!selectedDocId) return;

      setSignature(dataUrl);

      await API.post(`/documents/${selectedDocId}/sign`, {
        signature: dataUrl,
      });

      alert("Document signed successfully!");

      // refresh both
      fetchDocuments();
      const auditRes = await API.get(`/documents/${selectedDocId}/audit`);
      setAuditLogs(auditRes.data);

    } catch (err) {
      alert("Signing failed");
      console.log(err);
    }
  };

  // ---------------- LOGIN SCREEN ----------------
  if (!loggedIn) {
    return (
      <div className="h-screen flex items-center justify-center bg-gray-100">
        <form
          onSubmit={handleLogin}
          className="bg-white p-8 rounded-lg shadow-md w-80"
        >
          <h2 className="text-2xl font-bold mb-6 text-center">
            Document Signature Login
          </h2>

          <input
            type="email"
            placeholder="Email"
            className="w-full border p-2 mb-4 rounded"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />

          <input
            type="password"
            placeholder="Password"
            className="w-full border p-2 mb-4 rounded"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />

          <button
            type="submit"
            className="w-full bg-blue-600 text-white p-2 rounded hover:bg-blue-700"
          >
            Login
          </button>

          {message && (
            <p className="text-center mt-4 text-sm text-red-500">{message}</p>
          )}
        </form>
      </div>
    );
  }

  // ---------------- DASHBOARD ----------------
  return (
    <div className="min-h-screen bg-gray-100 p-10">
      <div className="max-w-5xl mx-auto bg-white p-6 rounded-lg shadow-md">

        <h1 className="text-2xl font-bold mb-4">My Documents</h1>

        {/* Upload */}
        <div className="mb-6">
          <input type="file" accept="application/pdf" onChange={handleUpload} />
        </div>

        {/* Document List */}
        <div className="space-y-3">
          {documents.map((doc) => (
  <div
    key={doc.id}
    className="border rounded p-3 flex justify-between items-center hover:bg-gray-50"
  >
    <div
      onClick={() => openDocument(doc.id)}
      className="cursor-pointer"
    >
      <p className="font-semibold">{doc.title}</p>
      <p className="text-sm text-gray-500 capitalize">{doc.status}</p>
    </div>

    <button
      onClick={async () => {
        try {
          const res = await API.get(`/documents/${doc.id}/share`);
          await navigator.clipboard.writeText(res.data.link);
          alert("Signing link copied to clipboard!");
        } catch {
          alert("Failed to generate link");
        }
      }}
      className="bg-blue-500 text-white px-3 py-1 rounded hover:bg-blue-600"
    >
      Share
    </button>
  </div>
))}

        </div>

        {/* PDF VIEWER */}
        {selectedDocUrl && (
          <div className="mt-8 border p-4">
            <h2 className="font-bold mb-4">Document Preview</h2>

            <iframe
              src={selectedDocUrl}
              title="PDF Viewer"
              className="w-full"
              style={{ height: "700px" }}
            />

            {/* Signature pad */}
            <div className="mt-6">
              <SignaturePad onSave={handleSignatureSave} />
            </div>
          </div>
        )}

        {/* Audit Trail */}
        {auditLogs.length > 0 && (
          <div className="mt-8 border p-4 bg-gray-50 rounded">
            <h2 className="font-bold mb-3">Audit Trail</h2>

            {auditLogs.map((log) => (
              <div key={log.id} className="text-sm border-b py-2">
                <p><b>Action:</b> {log.action}</p>
                <p><b>User ID:</b> {log.user_id}</p>
                <p><b>IP Address:</b> {log.ip_address}</p>
                <p><b>Time:</b> {new Date(log.created_at).toLocaleString()}</p>
              </div>
            ))}
          </div>
        )}

        {/* Saved signature preview */}
        {signature && (
          <div className="mt-6">
            <h3 className="font-semibold mb-2">Captured Signature</h3>
            <img src={signature} alt="signature" className="border p-2 bg-white" />
          </div>
        )}

        {/* Logout */}
        <button
          onClick={handleLogout}
          className="mt-6 bg-red-500 text-white px-4 py-2 rounded hover:bg-red-600"
        >
          Logout
        </button>

      </div>
    </div>
  );
}

export default App;
