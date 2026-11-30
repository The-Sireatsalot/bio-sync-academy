import PageMeta from "../components/PageMeta";
import { Bell, Flame, Smartphone } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";

export default function NotificationsPage() {
  const { isAuthenticated } = useAuth();

  if (!isAuthenticated) {
    return (
      <div className="max-w-md mx-auto px-4 py-20 text-center w-full">
        <Bell className="w-10 h-10 text-[#8A9BB0] mx-auto mb-4 opacity-50" />
        <h1 className="text-2xl font-bold text-white mb-4">Notifications</h1>
        <p className="text-[#8A9BB0]">Log in to see how Bio-Sync Academy keeps you on track.</p>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 w-full">
      <PageMeta
        title="Notifications — Bio-Sync Academy"
        description="Manage your Bio-Sync Academy notification preferences and study reminders."
        path="/notifications"
        noIndex={true}
      />
      <h1 className="text-3xl font-bold text-white mb-2 flex items-center gap-3">
        <Bell className="w-7 h-7 text-[#D1A84B]" />
        Notifications
      </h1>
      <p className="text-[#8A9BB0] text-sm mb-10">
        How Bio-Sync Academy keeps your study streak alive.
      </p>

      <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-6">
        <div className="flex items-center gap-3 mb-3">
          <div className="w-9 h-9 rounded-full bg-[#D1A84B]/10 flex items-center justify-center shrink-0">
            <Smartphone className="w-4 h-4 text-[#D1A84B]" />
          </div>
          <h2 className="text-lg font-semibold text-white">In-app reminders</h2>
        </div>
        <p className="text-[#8A9BB0] leading-relaxed">
          Whenever you have flashcards or questions due for review, or your daily streak is about to
          lapse, you'll see a banner right in the app so you never lose momentum. This is always on for
          every account — there's nothing to turn on or off.
        </p>

        <div className="flex items-center gap-3 mt-6 mb-3">
          <div className="w-9 h-9 rounded-full bg-orange-500/10 flex items-center justify-center shrink-0">
            <Flame className="w-4 h-4 text-orange-400" />
          </div>
          <h2 className="text-lg font-semibold text-white">Streak counter</h2>
        </div>
        <p className="text-[#8A9BB0] leading-relaxed">
          Your current streak is always visible in the top navigation bar, so you can track your
          consistency at a glance.
        </p>
      </div>
    </div>
  );
}
