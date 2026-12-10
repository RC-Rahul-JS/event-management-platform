import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Brand } from "./components/Icon";
import { LandingPageRenderer } from "./components/LandingPageRenderer";
import { Card, Loading } from "./components/UI";
import { api } from "./lib/api";

export function PublicEventPage() {
  const { slug } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    api
      .get(`/public/events/${encodeURIComponent(slug)}`)
      .then((res) => {
        if (active) setData(res.data);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err.response?.status === 404
            ? "This event is not published or could not be found."
            : err.response?.data?.error?.message ||
                "Unable to load event page right now.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  if (loading) {
    return (
      <div className="mx-auto max-w-2xl p-8">
        <Card className="p-6">
          <Loading>Loading event…</Loading>
        </Card>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-canvas px-4 py-12">
        <div className="mx-auto max-w-lg">
          <div className="mb-6">
            <Brand />
          </div>
          <Card className="p-6">
            <h1 className="text-xl font-semibold text-ink">
              Event unavailable
            </h1>
            <p className="mt-2 text-sm text-muted">
              {error || "This event is not publicly accessible."}
            </p>
            <div className="mt-5">
              <Link to="/" className="btn btn-secondary">
                Go to EventFlow
              </Link>
            </div>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <LandingPageRenderer
      event={data.event}
      landing={data.landing}
      registrationFields={data.registration_fields}
      ticketCategories={data.categories}
      availability={data.availability}
      publicSlug={slug}
    />
  );
}
