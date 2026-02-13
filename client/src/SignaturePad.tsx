import { useRef } from "react";
import SignatureCanvas from "react-signature-canvas";

interface Props {
  onSave: (dataUrl: string) => void;
}

export default function SignaturePad({ onSave }: Props) {
  const sigRef = useRef<SignatureCanvas | null>(null);

  const clear = () => {
    sigRef.current?.clear();
  };

  const save = () => {
    if (!sigRef.current || sigRef.current.isEmpty()) {
      alert("Please provide a signature first.");
      return;
    }

    const dataUrl = sigRef.current.toDataURL("image/png");
    onSave(dataUrl);
  };

  return (
    <div className="mt-6 border rounded p-4 bg-white">
      <h2 className="font-semibold mb-2">Sign Here</h2>

      <SignatureCanvas
        ref={sigRef}
        penColor="black"
        canvasProps={{
          width: 500,
          height: 200,
          className: "border rounded bg-gray-50",
        }}
      />

      <div className="flex gap-3 mt-3">
        <button
          onClick={clear}
          className="bg-gray-500 text-white px-4 py-1 rounded"
        >
          Clear
        </button>

        <button
          onClick={save}
          className="bg-green-600 text-white px-4 py-1 rounded"
        >
          Save Signature
        </button>
      </div>
    </div>
  );
}
