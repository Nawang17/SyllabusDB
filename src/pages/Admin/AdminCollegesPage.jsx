import { useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { collection, getDocsFromServer } from "firebase/firestore";
import { auth, db } from "../../../firebaseConfig";
import { Link, useNavigate } from "../../lib/navigation.jsx";
import { Alert, Button, Select, TextInput } from "../../components/ui/controls.jsx";
import { allowedAdminEmail, deleteEmptyCollege } from "./adminColleges.js";
import "./AdminApprovalPage.css";

const sortOptions = [
  { value: "name", label: "College name (A–Z)" },
  { value: "fewest", label: "Published syllabi (fewest first)" },
  { value: "most", label: "Published syllabi (most first)" },
];

function compareColleges(a, b, sort) {
  const byName = a.name.localeCompare(b.name);
  if (sort === "name") return byName;

  const countA = a.approvedSyllabiTotal;
  const countB = b.approvedSyllabiTotal;
  if (!Number.isFinite(countA)) return Number.isFinite(countB) ? 1 : byName;
  if (!Number.isFinite(countB)) return -1;
  return (sort === "fewest" ? countA - countB : countB - countA) || byName;
}

export default function AdminCollegesPage() {
  const navigate = useNavigate();
  const [colleges, setColleges] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("name");
  const [deleting, setDeleting] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user?.email !== allowedAdminEmail) {
        setColleges([]);
        navigate("/login");
        return;
      }
      try {
        const snapshot = await getDocsFromServer(collection(db, "colleges"));
        if (!active || auth.currentUser?.uid !== user.uid) return;
        setColleges(snapshot.docs.map((college) => ({
          ...college.data(),
          ref: college.ref,
          name: college.data().name || college.id,
        })));
      } catch (err) {
        if (active) setError(err.message || "Could not load colleges.");
      } finally {
        if (active) setLoading(false);
      }
    });
    return () => { active = false; unsubscribe(); };
  }, [navigate]);

  async function remove(college) {
    if (deleting || !window.confirm("Delete " + college.name + " from SyllabusDB?")) return;
    setDeleting(college.ref.id);
    setError("");
    setNotice("");
    try {
      await deleteEmptyCollege(college.ref);
      setColleges((current) => current.filter((item) => item.ref.id !== college.ref.id));
      setNotice(college.name + " was deleted.");
    } catch (err) {
      setError(err.message || "Could not delete the college.");
    } finally {
      setDeleting(null);
    }
  }

  const term = search.trim().toLowerCase();
  const matches = colleges.filter((college) => [college.name, college.ref.id, college.city, college.state]
    .some((value) => value?.toLowerCase().includes(term)))
    .sort((a, b) => compareColleges(a, b, sort));

  return (
    <main className="admin-approval-page">
      <header className="admin-page-header">
        <h1>Manage colleges</h1>
        <Link to="/admin">Approval queue</Link>
      </header>
      <p>You can delete colleges with no syllabi. Pending uploads must be resolved first.</p>
      <div className="admin-edit-grid">
        <TextInput label="Search colleges" value={search} onChange={(event) => setSearch(event.target.value)} />
        <Select label="Sort colleges" data={sortOptions} value={sort} onChange={(value) => setSort(value ?? "name")} />
      </div>
      {notice && <Alert color="green" role="status">{notice}</Alert>}
      {error && <Alert color="red" role="alert">{error}</Alert>}
      {loading && <p role="status">Loading colleges...</p>}
      {!loading && !error && matches.length === 0 && <p>No matching colleges.</p>}
      <div className="college-request-list">
        {matches.map((college) => (
          <article key={college.ref.id} className="college-request-card">
            <h2>{college.name}</h2>
            <p>{college.approved === false ? "Pending review" : "Published"} · {college.approvedSyllabiTotal ?? "Unknown"} published syllabi</p>
            {(college.city || college.state) && <p>{[college.city, college.state].filter(Boolean).join(", ")}</p>}
            <Button color="red" disabled={!!deleting || college.approvedSyllabiTotal > 0} loading={deleting === college.ref.id} onClick={() => remove(college)}>
              Delete college
            </Button>
          </article>
        ))}
      </div>
    </main>
  );
}
