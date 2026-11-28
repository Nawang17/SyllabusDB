import {
  collection, deleteField, getDocsFromServer, limit, query, runTransaction,
} from "firebase/firestore";
import { db } from "../../../firebaseConfig";

export const allowedAdminEmail = "nawangsherpa1010@gmail.com";

export async function deleteEmptyCollege(collegeRef) {
  const deletionId = crypto.randomUUID();
  const data = await runTransaction(db, async (transaction) => {
    const college = await transaction.get(collegeRef);
    if (!college.exists()) throw new Error("This college has already been deleted.");
    if (college.data().approvedSyllabiTotal > 0) {
      throw new Error("This college has published syllabi.");
    }
    transaction.update(collegeRef, { deleting: deletionId });
    return college.data();
  });

  try {
    const courses = await getDocsFromServer(collection(collegeRef, "courses"));
    if (courses.size > 499) throw new Error("This college has too many course records to delete here.");
    for (const course of courses.docs) {
      const syllabi = await getDocsFromServer(query(collection(course.ref, "syllabi"), limit(1)));
      if (!syllabi.empty) throw new Error("This college still has syllabi. Resolve its pending uploads first.");
    }
    await runTransaction(db, async (transaction) => {
      const college = await transaction.get(collegeRef);
      if (!college.exists() || college.data().deleting !== deletionId) throw new Error("The college changed during deletion. Try again.");
      for (const course of courses.docs) transaction.delete(course.ref);
      transaction.delete(collegeRef);
    });
    return data;
  } catch (error) {
    await runTransaction(db, async (transaction) => {
      const college = await transaction.get(collegeRef);
      if (college.exists() && college.data().deleting === deletionId) transaction.update(collegeRef, { deleting: deleteField() });
    });
    throw error;
  }
}
