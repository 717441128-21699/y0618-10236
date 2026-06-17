import { BrowserRouter as Router, Routes, Route, Navigate } from "react-router-dom";
import Analyzer from "@/pages/Analyzer";
import BatchProcessor from "@/pages/BatchProcessor";

export default function App() {
  return (
    <Router>
      <Routes>
        <Route path="/" element={<Analyzer />} />
        <Route path="/batch" element={<BatchProcessor />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Router>
  );
}
