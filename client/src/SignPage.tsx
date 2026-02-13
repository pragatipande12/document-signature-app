import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import SignaturePad from "./SignaturePad";
import API from "./api/api";

export default function SignPage() {
  const { token } = useParams();

  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  // Load document using public token
  useEffect(() => {
    const loadDocument = async () => {
      try {
        const res = await API.get(`/public/${token}`, {
          responseType: "blob",
        });

        const file = new Blob([res.data], { type: "application/pdf" });
        const url = URL.createObjectURL(file);

        setPdfUrl(url);
      } catch (err) {
        setMessage("Invalid or expired signing link.");
      }
    };

    loadDocument();
  }, [token]);

  // When user signs
  const handleSign = async (dataUrl: string) => {
    try {
      await API.post(`/public/${token}/sign`, {
        signature: dataUrl,
      });

      setMessage("Document signed successfully. You may close this page.");
      setPdfUrl(null);
    } catch (err) {
      setMessage("Signing failed.");
    }
  };

  return (
    <div className="min-h-screen bg-gray-100 p-10 flex justify-center">
      <div className="bg-white p-6 rounded-lg shadow-md w-full max-w-4xl">

        <h1 className="text-2xl font-bold mb-4 text-center">
          Document Signing
        </h1>

        {message && (
          <p className="text-center text-red-500 mb-4">{message}</p>
        )}

        {pdfUrl && (
          <>
            <iframe
              src={pdfUrl}
              title="Document"
              className="w-full border"
              style={{ height: "650px" }}
            />

            <SignaturePad onSave={handleSign} />
          </>
        )}
      </div>
    </div>
  );
}
