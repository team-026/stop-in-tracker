"""Clearly fake sample records for the standalone copy. No real customers, people or phone numbers."""
T = "2026-12-01T15:00:00Z"

def stop(company, address, lat, lng, status, contact, scope, rental, first, nxt, note, last="2026-12-01", rep="Sample Rep", tags=None, isGC=False):
    d = {"company": company, "address": address, "lat": lat, "lng": lng, "status": status,
         "rep": rep, "contactName": contact, "contactPhone": "555-0100", "contactEmail": "",
         "onsite": "", "scope": scope, "duration": "", "rentalCo": rental, "firstCall": first, "secondCall": "",
         "lastTouch": last, "nextFollow": nxt, "followEvery": "", "followStart": "",
         "notes": note, "check": "", "tags": tags or [], "photos": [], "pastContacts": [],
         "history": [{"date": last, "contact": contact, "note": note}],
         "source": "sample", "createdAt": T, "updatedAt": T}
    if isGC: d["isGC"] = True
    return d

SEED = {
  "stops": {
    "sample1": stop("Maple Example Builders (sample)", "100 Sample Road, Milton, ON", 43.5183, -79.8774, "Active",
                    "Pat (site super)", "Two-storey commercial building", "Example Rentals", "Stephensons", "2026-12-09",
                    "Sample stop. Needs a scissor lift in two weeks.", tags=["Hot lead"], isGC=True),
    "sample2": stop("Pine Test Framing (sample)", "100 Sample Road, Milton, ON", 43.5183, -79.8774, "Active",
                    "Sam", "Framing subcontractor", "Owns equipment", "", "2026-12-10",
                    "Sample subcontractor on the same site."),
    "sample3": stop("Cedar Demo Homes (sample)", "200 Example Street, Georgetown, ON", 43.6497, -79.9180, "Upcoming",
                    "Jordan", "New subdivision, phase 1", "", "", "2026-12-08",
                    "Sample site to visit next week.", last="2026-11-28", tags=["New build"]),
    "sample4": stop("Birch Placeholder Paving (sample)", "300 Placeholder Line, Halton Hills, ON", 43.5900, -79.9600, "Watching",
                    "Alex", "Parking lot work, paused for winter", "Example Rentals", "Example Rentals", "",
                    "Sample dormant site. Check back in spring.", last="2026-11-15", tags=["Competitor site"]),
  },
  "customers": {
    "maple-example-builders-sample": {"name": "Maple Example Builders (sample)", "phase": "building", "phaseSince": "2026-12-01",
        "rep": "Sample Rep", "firstCall": "Stephensons", "secondCall": "", "followEvery": "14", "followStart": "2026-12-09",
        "notes": "Sample customer profile.", "tags": [],
        "contacts": [{"name": "Pat", "role": "Site super", "phone": "555-0100", "email": ""}]},
    "pine-test-framing-sample": {"name": "Pine Test Framing (sample)", "phase": "first", "phaseSince": "2026-12-01"},
    "cedar-demo-homes-sample": {"name": "Cedar Demo Homes (sample)", "phase": "prospect", "phaseSince": "2026-11-28"},
    "birch-placeholder-paving-sample": {"name": "Birch Placeholder Paving (sample)", "phase": "prospect", "phaseSince": "2026-11-15"},
  },
  "reps": {
    "samplerep": {"name": "Sample Rep", "role": "KAM", "title": "", "phone": "555-0199", "email": ""},
  },
  "deals": {
    "sampledeal": {"title": "Scissor lift rental (sample)", "company": "Maple Example Builders (sample)", "siteId": "sample1",
        "value": "2500", "stage": "quoted", "rep": "Sample Rep", "expected": "2026-12-15", "notes": "Sample deal.",
        "closedAt": "", "createdAt": T, "updatedAt": T},
  },
  "tasks": {
    "sampletask": {"title": "Drop off a quote (sample)", "company": "Maple Example Builders (sample)", "siteId": "sample1",
        "details": "Sample task.", "due": "2026-12-09", "asked": "2026-12-01", "status": "open", "cancelled": False,
        "rep": "", "requestedBy": "", "doneAt": "", "doneNote": "", "createdAt": T, "updatedAt": T},
  },
  "settings": {}, "followups": {}, "mappins": {},
}
