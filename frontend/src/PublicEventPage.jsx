import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Brand } from "./components/Icon";
import { LandingPageRenderer } from "./components/LandingPageRenderer";
import { Card, Loading } from "./components/UI";
import { api } from "./lib/api";

function makeSubmissionKey() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `sub_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function PublicEventPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [submissionKey] = useState(() => makeSubmissionKey());

  const loadEvent = useCallback(async () => {
    const res = await api.get(`/public/events/${encodeURIComponent(slug)}`);
    return res.data;
  }, [slug]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    loadEvent()
      .then((payload) => {
        if (active) setData(payload);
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
  }, [loadEvent]);

  async function handleRegister(ticketCategoryId, answers) {
    setSubmitting(true);
    setSubmitError("");
    try {
      const hasFiles = Object.values(answers).some(
        (v) => typeof File !== "undefined" && v instanceof File,
      );
      let payload;
      if (hasFiles) {
        const form = new FormData();
        form.append("ticket_category_id", String(ticketCategoryId));
        form.append("submission_key", submissionKey);
        const plainAnswers = {};
        Object.entries(answers).forEach(([fid, val]) => {
          if (typeof File !== "undefined" && val instanceof File) {
            form.append(`file_${fid}`, val);
          } else {
            plainAnswers[fid] = val;
          }
        });
        form.append("answers_json", JSON.stringify(plainAnswers));
        payload = form;
      } else {
        payload = {
          ticket_category_id: ticketCategoryId,
          answers,
          submission_key: submissionKey,
        };
      }
      const { data: receipt } = await api.post(
        `/public/events/${encodeURIComponent(slug)}/register`,
        payload,
      );
      navigate(`/registration/${receipt.receipt_token}`, {
        state: { receipt },
      });
    } catch (err) {
      const message =
        err.response?.data?.error?.message ||
        "Unable to complete registration. Please check your details and try again.";
      setSubmitError(message);
      if (err.response?.status === 409) {
        loadEvent()
          .then((fresh) => setData(fresh))
          .catch(() => {});
      }
    } finally {
      setSubmitting(false);
    }
  }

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
      submitting={submitting}
      submitError={submitError}
      onRegisterSubmit={handleRegister}
    />
  );
}
