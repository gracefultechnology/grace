package technology.graceful.grace;

import org.junit.Test;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

// spec/app/files.md, "Story: Save, share and remove the chosen file"
public final class GraceEnclaveRequestInstrumentedTest {
 private static final String DOCUMENTS = "/api/product/enclave/documents";

 @Test public void deletingAPaperNamesItInTheAddress() {
  assertTrue(GraceEnclaveRequest.allowed("DELETE", DOCUMENTS + "?documentId=3f1c2a9e-77aa-4c1b-9d55-0a1b2c3d4e5f"));
  assertTrue(GraceEnclaveRequest.allowed("DELETE", DOCUMENTS + "?documentId=scan%3A12%2F%C3%A9.pdf"));
  assertTrue(GraceEnclaveRequest.allowed("GET", DOCUMENTS));
  assertTrue(GraceEnclaveRequest.allowed("POST", "/api/product/enclave/companion/care-circle"));
 }

 @Test public void noOtherRequestCarriesAQuery() {
  assertFalse(GraceEnclaveRequest.allowed("GET", DOCUMENTS + "?documentId=paper-1"));
  assertFalse(GraceEnclaveRequest.allowed("POST", DOCUMENTS + "?documentId=paper-1"));
  assertFalse(GraceEnclaveRequest.allowed("DELETE", "/api/product/enclave/reminders?documentId=paper-1"));
  assertFalse(GraceEnclaveRequest.allowed("DELETE", DOCUMENTS + "?householdId=home"));
  assertFalse(GraceEnclaveRequest.allowed("DELETE", DOCUMENTS + "?documentId="));
  assertFalse(GraceEnclaveRequest.allowed("DELETE", DOCUMENTS + "?documentId=paper-1&householdId=home"));
  assertFalse(GraceEnclaveRequest.allowed("DELETE", DOCUMENTS + "?documentId=paper-1#top"));
  assertFalse(GraceEnclaveRequest.allowed("DELETE", DOCUMENTS + "?documentId=" + "a".repeat(301)));
 }

 @Test public void aPathStaysInsideTheHousehold() {
  assertFalse(GraceEnclaveRequest.allowed("DELETE", "/api/product/enclave/../documents?documentId=paper-1"));
  assertFalse(GraceEnclaveRequest.allowed("GET", "/api/product/enclave/../accounts"));
  assertFalse(GraceEnclaveRequest.allowed("GET", "/api/product/enclave//documents"));
  assertFalse(GraceEnclaveRequest.allowed("GET", "/api/auth/session"));
 }
}
