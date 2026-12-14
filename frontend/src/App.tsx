import { FileQuestion } from "lucide-react";
import { Route, Routes } from "react-router-dom";
import { EmptyState } from "./components/UI";
import Layout from "./components/Layout";
import Chat from "./pages/Chat";
import Dashboard from "./pages/Dashboard";
import Landing from "./pages/Landing";
import PdfViewer from "./pages/PdfViewer";
import Settings from "./pages/Settings";

function NotFound() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center px-4">
      <EmptyState
        icon={<FileQuestion className="h-7 w-7" />}
        title="Page not found"
        description="The page you are looking for does not exist. Head back to the dashboard."
      >
        <a className="btn btn-primary" href="/dashboard">
          Go to dashboard
        </a>
      </EmptyState>
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route element={<Layout />}>
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/chat" element={<Chat />} />
        <Route path="/pdf/:docId" element={<PdfViewer />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
