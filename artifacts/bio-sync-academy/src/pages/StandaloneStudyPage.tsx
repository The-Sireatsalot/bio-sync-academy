import type { ReactNode } from "react";
import PageMeta from "../components/PageMeta";

export default function StandaloneStudyPage({
  title,
  description,
  path,
  children,
}: {
  title: string;
  description: string;
  path: string;
  children: ReactNode;
}) {
  return (
    <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-8">
      <PageMeta title={`${title} — Bio-Sync Academy`} description={description} path={path} />
      <header className="mb-8">
        <h1 className="text-3xl font-bold text-white">{title}</h1>
        <p className="mt-2 text-[#8A9BB0]">{description}</p>
      </header>
      {children}
    </div>
  );
}
