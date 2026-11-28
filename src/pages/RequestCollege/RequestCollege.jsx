import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { doc, getDocFromServer } from "firebase/firestore";
import { db } from "../../../firebaseConfig";
import { Link } from "../../lib/navigation.jsx";
import { generateCollegeId } from "../../utils/adminCollegeEdit.js";
import { validateCollegeRequest } from "../../utils/collegeRequest.js";
import "./RequestCollege.css";

export default function RequestCollege() {
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [lookup, setLookup] = useState(null);
  const [retry, setRetry] = useState(0);
  const { details, errors } = validateCollegeRequest(name);
  const id = generateCollegeId(details.name);
  const result = lookup?.id === id ? lookup : null;
  const checking = !!id && !result;

  useEffect(() => {
    document.title = "SyllabusDB | Request a College";
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    if (!id) return;
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const snapshot = await getDocFromServer(doc(db, "colleges", id));
        if (active) setLookup({
          id,
          status: snapshot.exists() ? "exists" : "available",
          approved: snapshot.exists() && snapshot.data().approved !== false,
        });
      } catch {
        if (active) setLookup({ id, status: "error" });
      }
    }, 450);
    return () => { active = false; clearTimeout(timer); };
  }, [id, retry]);

  return (
    <main className="request-college-page">
      <section className="request-card" aria-labelledby="request-college-heading">
        <header className="request-header">
          <h1 id="request-college-heading">Request a college</h1>
          <p>You’ll need to upload at least one syllabus for this college to be approved. Continue to the upload form to submit both together.</p>
        </header>
        <form className="request-form" onSubmit={(event) => {
          event.preventDefault();
          if (result?.status === "available" && !errors.name) {
            void navigate({ to: "/uploadSyllabus", search: { requestedCollege: details.name } });
          }
        }}>
          <div className="request-field">
            <label htmlFor="request-college-name">College name <span aria-hidden="true">*</span></label>
            <input id="request-college-name" name="collegeName" autoComplete="organization" value={name} onChange={(event) => {
              const nextName = event.target.value;
              if (generateCollegeId(nextName) !== id) setLookup(null);
              setName(nextName);
            }} placeholder="Boston University" required aria-describedby="request-college-status" />
            <div id="request-college-status" role="status">
              {checking && "Checking college name…"}
              {name.trim() && errors.name && <span className="request-field-error">{errors.name}</span>}
              {result?.status === "available" && "This college is available to request."}
              {result?.status === "exists" && (result.approved ? "This college is already listed." : "This college already has a pending request.")}
              {result?.status === "error" && "Couldn’t check the college name. Try again."}
            </div>
            {result?.status === "exists" && <Link to="/uploadSyllabus/$collegeName" params={{ collegeName: id }}>Upload a syllabus for this college</Link>}
            {result?.status === "error" && <button className="request-secondary" type="button" onClick={() => {
              setLookup(null);
              setRetry((attempt) => attempt + 1);
            }}>Retry name check</button>}
          </div>
          <button className="request-primary" type="submit" disabled={result?.status !== "available" || !!errors.name}>
            Continue to syllabus upload
          </button>
        </form>
      </section>
    </main>
  );
}
