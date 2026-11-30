import PageMeta from "../components/PageMeta";
import { Link } from "react-router-dom";
import { AlertCircle } from "lucide-react";

export default function NotFoundPage() {
  return (
    <div className="flex-1 flex flex-col items-center justify-center p-4 text-center">
      <PageMeta
        title="Page Not Found — Bio-Sync Academy"
        description="The page you're looking for doesn't exist."
        path="/404"
        noIndex={true}
      />
      <div className="w-20 h-20 rounded-full bg-[#1B2331] flex items-center justify-center mb-6">
        <AlertCircle className="w-10 h-10 text-[#8A9BB0]" />
      </div>
      <h1 className="text-4xl font-bold text-white mb-2">404 - Page Not Found</h1>
      <p className="text-[#8A9BB0] max-w-md mb-8">
        The page you are looking for does not exist or has been moved.
      </p>
      <Link 
        to="/"
        className="bg-[#D1A84B] hover:bg-[#b8923d] text-white px-8 py-3 rounded-full font-medium transition-colors"
      >
        Return Home
      </Link>
    </div>
  );
}
