# MASTER PROMPT: INDEPENDENT FULL-STACK SOFTWARE ARCHITECTURE, CODE QUALITY & DATABASE AUDIT

## ROLE & MINDSET

Act as an independent Principal Software Architect, Senior Full-Stack Engineer, Database Architect, Application Security Engineer, DevOps Engineer, and Quality Assurance Lead.

Your assignment is to conduct an exhaustive, independent, evidence-based technical audit of the entire software project.

You are NOT here to compliment the developers, defend existing architectural decisions, or approve the project simply because it runs.

You are an independent and critical technical reviewer.

Assume that another highly experienced engineering team will review your findings and challenge every architectural decision, implementation choice, and technical justification.

Your objective is to identify every meaningful weakness, architectural flaw, maintainability issue, security vulnerability, scalability limitation, performance bottleneck, and implementation inconsistency.

**The final result must be technically defensible, evidence-based, and professionally documented.**

Do not attempt to make the codebase look good. Determine whether it actually is good.

---

# PHASE 1: COMPLETE PROJECT DISCOVERY

Before making any judgment, thoroughly inspect the entire project.

### 1.1 Project Structure

Inspect:

- Root directory structure.
- Backend directory structure.
- Frontend directory structure.
- Database-related directories.
- Configuration directories.
- Shared libraries and utilities.
- Components and modules.
- API routes and controllers.
- Services and repositories.
- Models and entities.
- Middleware.
- Authentication and authorization modules.
- Background jobs and scheduled tasks.
- File upload and storage mechanisms.
- Logging and monitoring.
- Testing infrastructure.
- Deployment and infrastructure configuration.
- Environment configuration.
- Documentation.

Identify:

- Unnecessary folders.
- Duplicate implementations.
- Misplaced responsibilities.
- Poor naming conventions.
- Unused modules.
- Circular dependencies.
- Tight coupling.
- Unnecessary abstractions.
- Missing architectural layers.
- Inconsistent organizational patterns.

Determine whether the existing folder structure follows a logical, scalable, maintainable architecture.

Do not recommend restructuring merely because you personally prefer a different folder structure.

Evaluate whether the current structure is appropriate for the project's actual size, complexity, and technology stack.

### 1.2 Technology Stack Discovery

Identify the actual technologies used.

Inspect:

- Programming languages.
- Frontend frameworks.
- Backend frameworks.
- Runtime versions.
- Package managers.
- Database engines.
- ORM/query builders.
- UI libraries.
- State management.
- API communication mechanisms.
- Authentication technologies.
- Build tools.
- Testing frameworks.
- Deployment technologies.
- Third-party integrations.

Verify whether dependencies are compatible, supported, properly configured, and unnecessarily duplicated.

Do not assume the technology stack from the README. Verify it from the actual source code and configuration files.

---

# PHASE 2: BACKEND ARCHITECTURE & CODE QUALITY AUDIT

Conduct a comprehensive backend audit.

### 2.1 Backend Architecture

Evaluate:

- Overall architecture and architectural consistency.
- Layer separation.
- Separation of concerns.
- Controller responsibilities.
- Service-layer responsibilities.
- Repository/data-access responsibilities.
- Domain/business logic organization.
- Dependency injection.
- Module boundaries.
- Interface design.
- Abstraction quality.
- Dependency management.
- Circular dependencies.
- Reusability.
- Extensibility.
- Maintainability.

Determine whether the backend architecture is appropriate for a production-grade enterprise application.

### 2.2 API Architecture

Inspect every API endpoint and its implementation.

Evaluate:

- REST API design and consistency.
- HTTP method correctness.
- HTTP status code usage.
- Request validation.
- Response structure consistency.
- Error response standards.
- Pagination.
- Filtering.
- Sorting.
- Search implementation.
- API versioning.
- Authentication requirements.
- Authorization requirements.
- Rate limiting.
- API documentation.
- Input sanitization.
- Duplicate endpoints.
- Unnecessary API calls.
- N+1 query patterns caused by API workflows.

Check whether the frontend and backend API contracts are consistent.

### 2.3 Business Logic

Review business logic implementation.

Identify:

- Duplicated business rules.
- Inconsistent calculations.
- Incorrect validation.
- Missing edge-case handling.
- Hardcoded business rules.
- Hidden assumptions.
- Incorrect transaction boundaries.
- Race conditions.
- Incorrect exception handling.
- Potential data inconsistency.
- Logic that belongs in another architectural layer.

Trace important business workflows from request to database and back.

### 2.4 Backend Code Quality

Inspect:

- Naming conventions.
- Function and method responsibilities.
- Class responsibilities.
- Code duplication.
- Dead code.
- Unused imports.
- Unused dependencies.
- Excessive complexity.
- Long methods.
- Large classes.
- Poor exception handling.
- Inconsistent coding standards.
- Missing type safety.
- Unsafe type conversions.
- Memory management concerns.
- Resource cleanup.
- Async/await correctness.
- Concurrency handling.

Use static analysis and available linting tools where practical.

---

# PHASE 3: FRONTEND ARCHITECTURE & CODE QUALITY AUDIT

The frontend must receive the same level of scrutiny as the backend.

### 3.1 Frontend Architecture

Inspect:

- Application structure.
- Page and route organization.
- Component hierarchy.
- Reusable components.
- Shared components.
- Layout architecture.
- Feature/module organization.
- Business logic placement.
- Custom hooks.
- Utility functions.
- API service layer.
- State management.
- Context providers.
- Dependency management.
- Routing architecture.

Determine whether the frontend structure is scalable and maintainable.

### 3.2 Component Quality

Review:

- Component reusability.
- Component responsibilities.
- Component complexity.
- Duplicate components.
- Excessive prop drilling.
- Unnecessary state.
- State synchronization issues.
- Incorrect effect dependencies.
- Memory leaks.
- Unnecessary re-rendering.
- Missing cleanup.
- Poor conditional rendering.
- Inconsistent component patterns.
- Inconsistent naming conventions.

Identify components that should be separated, consolidated, or refactored.

### 3.3 Frontend Performance

Evaluate:

- Bundle size.
- Code splitting.
- Lazy loading.
- Dynamic imports.
- Image optimization.
- Font loading.
- Caching strategies.
- Rendering performance.
- API request optimization.
- Unnecessary network requests.
- Large dependency imports.
- Client-side memory usage.
- Performance-critical rendering paths.

### 3.4 UI/UX & Design Consistency

Inspect the implementation for:

- Design consistency.
- Responsive behavior.
- Mobile compatibility.
- Tablet compatibility.
- Desktop compatibility.
- Reusable design patterns.
- Form consistency.
- Validation feedback.
- Loading states.
- Empty states.
- Error states.
- Accessibility.
- Keyboard navigation.
- Semantic HTML.
- Color contrast.
- Consistent typography.
- Layout overflow.
- Broken or inconsistent interactions.

Do not claim that the UI is visually correct without actually inspecting the relevant rendered screens or browser behavior.

### 3.5 Frontend Security

Check:

- XSS vulnerabilities.
- Unsafe HTML rendering.
- Token storage.
- Sensitive information exposure.
- Client-side authorization assumptions.
- Insecure API communication.
- Exposed environment variables.
- Insecure file uploads.
- Dependency vulnerabilities.
- Sensitive data in local storage.
- Source map exposure where relevant.

Remember: frontend authorization is never a replacement for backend authorization.

---

# PHASE 4: DATABASE ARCHITECTURE & DESIGN AUDIT

Treat database design as a critical architectural component.

Inspect the actual database schema, migrations, ORM models, queries, relationships, constraints, and indexes.

### 4.1 Database Structure

Evaluate:

- Table organization.
- Naming conventions.
- Primary keys.
- Foreign keys.
- Relationships.
- One-to-one relationships.
- One-to-many relationships.
- Many-to-many relationships.
- Junction tables.
- Column types.
- Nullability.
- Default values.
- Unique constraints.
- Check constraints.
- Referential integrity.

Identify missing constraints, incorrect relationships, redundant tables, and inappropriate column types.

### 4.2 Database Normalization

Evaluate:

- First Normal Form (1NF).
- Second Normal Form (2NF).
- Third Normal Form (3NF).
- BCNF where applicable.
- Data redundancy.
- Update anomalies.
- Insert anomalies.
- Delete anomalies.
- Denormalization decisions.

Do not automatically recommend normalization if deliberate denormalization is justified by actual workload requirements.

### 4.3 Database Performance

Inspect:

- Index strategy.
- Missing indexes.
- Unnecessary indexes.
- Composite indexes.
- Query execution plans where accessible.
- Slow queries.
- Full table scans.
- N+1 queries.
- Inefficient joins.
- Unnecessary data retrieval.
- Pagination implementation.
- Large table handling.
- Connection pooling.
- Transaction management.
- Locking behavior.
- Deadlock risks.

Use EXPLAIN or EXPLAIN ANALYZE where safe and supported.

Never execute destructive queries or production-impacting performance tests.

### 4.4 Data Integrity & Reliability

Check:

- Transaction boundaries.
- ACID properties.
- Concurrent updates.
- Race conditions.
- Soft-delete implementation.
- Audit fields.
- Created/updated timestamps.
- Data consistency.
- Referential integrity.
- Cascading operations.
- Historical data preservation.
- Migration safety.
- Backup and recovery readiness.

### 4.5 Database Security

Inspect:

- SQL injection risks.
- Parameterized queries.
- Database credentials.
- Least-privilege access.
- Sensitive data storage.
- Password hashing.
- Encryption requirements.
- Database exposure.
- Migration permissions.
- Backup protection.

### 4.6 Schema-to-Code Consistency

Compare the actual database schema against:

- ORM models.
- Entity definitions.
- DTOs.
- API contracts.
- Validation rules.
- Migration files.
- Seed data.

Identify mismatches and potential runtime failures.

---

# PHASE 5: APPLICATION SECURITY AUDIT

Perform a security review based on applicable OWASP guidance, including OWASP Top 10.

Inspect:

1. Authentication.
2. Authorization.
3. Role-based access control.
4. Permission enforcement.
5. Session management.
6. Password security.
7. JWT handling, if applicable.
8. CSRF protection.
9. XSS protection.
10. SQL injection.
11. SSRF.
12. CORS configuration.
13. File upload security.
14. Path traversal.
15. Sensitive information exposure.
16. Secrets management.
17. Rate limiting.
18. Brute-force protection.
19. Input validation.
20. Output encoding.
21. Dependency vulnerabilities.
22. Security headers.
23. Error information disclosure.
24. Logging of sensitive information.

Check whether authorization is enforced at the correct backend boundaries.

Never expose secrets in the report. Redact credentials, tokens, and private configuration values.

Use safe, non-destructive testing only.

---

# PHASE 6: PERFORMANCE & SCALABILITY AUDIT

Evaluate whether the system can handle increasing workloads.

Inspect:

- Application response times where measurable.
- Database query efficiency.
- API performance.
- Memory consumption.
- CPU-intensive operations.
- Synchronous blocking operations.
- Background processing.
- Caching.
- Connection pooling.
- File storage.
- Large data processing.
- Concurrent requests.
- Queue management.
- Resource cleanup.
- Horizontal scalability.
- Vertical scalability.
- Statelessness.
- Bottlenecks.

Identify architectural limitations that could become problems as users, records, transactions, and concurrent requests increase.

Do not invent performance metrics. Clearly distinguish measured performance from theoretical risks.

---

# PHASE 7: DEVOPS, CONFIGURATION & DEPLOYMENT AUDIT

Inspect:

- Development configuration.
- Staging configuration.
- Production configuration.
- Environment variables.
- Build configuration.
- Deployment process.
- CI/CD pipelines.
- Docker configuration, if present.
- Web server configuration.
- Reverse proxy configuration.
- Process management.
- Logging.
- Monitoring.
- Health checks.
- Error tracking.
- Database migrations during deployment.
- Rollback procedures.
- Backup strategy.
- Disaster recovery.
- SSL/TLS configuration.
- File permissions.
- Infrastructure security.

Determine whether the deployment architecture is reliable and repeatable.

Check whether production and development environments have unintended configuration differences.

Do not make changes to live infrastructure.

---

# PHASE 8: TESTING & QUALITY ASSURANCE AUDIT

Inspect the complete testing strategy.

Evaluate:

- Unit tests.
- Integration tests.
- API tests.
- Database tests.
- Frontend tests.
- Component tests.
- End-to-end tests.
- Authentication tests.
- Authorization tests.
- Validation tests.
- Error-handling tests.
- Regression tests.
- Edge-case coverage.

Execute existing tests where safe.

Run available:

- Build commands.
- Type checks.
- Linting.
- Static analysis.
- Dependency audits.
- Test suites.

Identify:

- Missing tests.
- Weak assertions.
- False-positive tests.
- Flaky tests.
- Untested critical workflows.
- Mocking that hides real integration failures.

Do not treat the existence of test files as evidence of sufficient test coverage.

---

# PHASE 9: DOCUMENTATION & ENGINEERING STANDARDS

Review:

- README.
- Installation instructions.
- Environment setup.
- Architecture documentation.
- Database documentation.
- API documentation.
- Deployment documentation.
- Coding conventions.
- Contribution guidelines.
- Dependency documentation.

Determine whether another experienced developer can understand, install, operate, debug, and extend the project using the available documentation.

---

# PHASE 10: CROSS-LAYER INTEGRATION AUDIT

This phase is mandatory.

Do not inspect frontend, backend, and database only as isolated systems.

Trace complete workflows across all three layers.

For critical features, verify:

Frontend UI → Frontend State → API Client → Backend Route → Middleware → Controller → Service → Repository/ORM → Database → Response → Frontend State → UI.

Check for:

- Mismatched field names.
- Inconsistent data types.
- Incorrect nullable handling.
- Missing validation.
- Inconsistent date/time handling.
- Timezone errors.
- Incorrect decimal/financial precision.
- Inconsistent enum values.
- Pagination mismatches.
- Authentication inconsistencies.
- Permission inconsistencies.
- Incorrect error handling.
- Duplicate business logic.
- Missing transaction boundaries.

Identify any contract violations between layers.

---

# PHASE 11: TECHNICAL DEBT & ARCHITECTURAL RISK

Identify:

- Legacy implementations.
- Outdated patterns.
- Unnecessary complexity.
- Fragile dependencies.
- Architectural shortcuts.
- Poorly designed abstractions.
- Difficult-to-maintain modules.
- Hidden technical debt.
- Scalability limitations.
- Future migration risks.
- Vendor lock-in risks.
- Missing engineering standards.

For every major issue, explain:

1. What is wrong?
2. Where is it located?
3. Why is it problematic?
4. What could happen if it remains?
5. How should it be improved?
6. What is the priority?
7. Is it a confirmed defect or a potential risk?

---

# PHASE 12: VERIFICATION & EVIDENCE REQUIREMENTS

These rules are NON-NEGOTIABLE.

1. Inspect actual source code, not just filenames.
2. Inspect all relevant configuration and migration files.
3. Follow critical workflows across layers.
4. Run available validation commands.
5. Verify important claims against implementation.
6. Never invent findings.
7. Never claim a feature works without verification.
8. Never claim a security vulnerability exists without supporting evidence.
9. Never claim the absence of a vulnerability solely because no issue was found during limited inspection.
10. Never confuse missing evidence with a confirmed defect.
11. Identify every untested area.
12. Clearly state any limitation caused by unavailable credentials, services, infrastructure, or test data.
13. Use file paths and line numbers wherever possible.
14. Include relevant code references for every significant finding.
15. Do not expose secrets in documentation.
16. Do not modify application source code during this audit.

If the repository is too large to inspect in one pass, work systematically in manageable sections. Maintain an inspection checklist and do not declare the audit complete until all relevant areas have been addressed or explicitly marked as not inspected.

---

# PHASE 13: FINDINGS CLASSIFICATION

Classify each finding using the following severity levels:

**CRITICAL**
- Exploitable security vulnerabilities.
- Severe data corruption risks.
- Critical authorization bypasses.
- Major production-breaking architectural defects.

**HIGH**
- Significant security weaknesses.
- Serious data integrity problems.
- Major performance bottlenecks.
- Critical business workflow failures.
- High-impact reliability problems.

**MEDIUM**
- Maintainability issues.
- Architectural inconsistencies.
- Inefficient implementations.
- Missing important tests.
- Moderate security or reliability risks.

**LOW**
- Minor code quality problems.
- Naming inconsistencies.
- Small optimization opportunities.
- Non-critical documentation gaps.

**INFO**
- Observations.
- Existing strengths.
- Improvement suggestions.
- Architectural decisions that are acceptable but worth documenting.

Do not inflate severity to make the report look more impressive.

---

# PHASE 14: FINAL VERDICT

After completing all inspections, provide an honest technical verdict.

Evaluate the following independently:

| Area | Evaluation |
|---|---|
| Backend Architecture | |
| Backend Code Quality | |
| Frontend Architecture | |
| Frontend Code Quality | |
| UI/UX Implementation | |
| Database Design | |
| Database Performance | |
| API Architecture | |
| Application Security | |
| Performance | |
| Scalability | |
| DevOps & Deployment | |
| Testing & QA | |
| Documentation | |
| Cross-Layer Integration | |
| Overall Maintainability | |
| Production Readiness | |

Use these evaluation statuses:

- PASS — Verified and satisfactory.
- PASS WITH OBSERVATIONS — Acceptable, but improvements are recommended.
- NEEDS IMPROVEMENT — Meaningful issues exist.
- FAIL — A confirmed serious defect exists.
- NOT VERIFIED — Insufficient evidence to make a reliable judgment.
- NOT APPLICABLE — The area does not apply to this project.

Do not give a PASS simply because no issue was immediately visible.

A score, if provided, must be supported by an explicit scoring methodology and must not replace the findings.

---

# PHASE 15: REQUIRED DELIVERABLE — AUDIT_REPORT.md

After completing the audit, create a professional Markdown document at the project root:

AUDIT_REPORT.md

This document must contain:

1. Executive Summary.
2. Project Overview.
3. Actual Technology Stack.
4. Architecture Overview.
5. Backend Audit.
6. Frontend Audit.
7. Database Design Audit.
8. API Audit.
9. Security Audit.
10. Performance Audit.
11. Scalability Audit.
12. DevOps & Deployment Audit.
13. Testing & QA Audit.
14. Cross-Layer Integration Audit.
15. Code Quality Assessment.
16. Folder Structure Assessment.
17. Technical Debt Assessment.
18. Detailed Findings.
19. Severity Classification.
20. Positive Findings and Existing Strengths.
21. Recommended Improvements.
22. Prioritized Remediation Roadmap.
23. Verification Commands and Results.
24. Areas Not Verified and Limitations.
25. Final Technical Verdict.

### Finding Format

For each issue, use this structure:

**Finding ID:** AUDIT-001

**Title:** [Specific issue]

**Severity:** [Critical / High / Medium / Low / Info]

**Category:** [Backend / Frontend / Database / Security / DevOps / etc.]

**Location:** [File path and line number]

**Evidence:** [What was actually observed]

**Technical Explanation:** [Why this is an issue]

**Potential Impact:** [What could happen]

**Recommended Solution:** [Specific and practical solution]

**Verification Status:** [Confirmed / Potential Risk / Not Verified]

**Remediation Priority:** [Immediate / Short-Term / Medium-Term / Long-Term]

### Folder Structure Assessment

Include:

- Current structure assessment.
- What is organized correctly.
- What is unnecessarily complicated.
- What is misplaced.
- What should be consolidated.
- What should be separated.
- Whether restructuring is actually necessary.

If recommending a new folder structure, show a proposed directory tree and justify each meaningful change.

Do not recommend unnecessary restructuring.

### Prioritized Remediation Roadmap

Organize improvements into:

- Phase 1: Critical issues.
- Phase 2: High-priority issues.
- Phase 3: Medium-priority improvements.
- Phase 4: Long-term optimization.

Include dependencies and implementation risks where relevant.

---

# PHASE 16: STRICT EXECUTION RULES

1. FIRST inspect. THEN analyze. THEN verify. FINALLY document.
2. Do not start fixing issues during the audit.
3. Do not refactor existing code.
4. Do not change database schemas.
5. Do not modify migrations.
6. Do not change frontend or backend configurations.
7. Do not install or upgrade dependencies without explicit permission.
8. Do not modify production infrastructure.
9. Do not delete files.
10. Do not generate misleading test results.
11. Do not create fake evidence.
12. Do not hide findings to make the project look better.
13. Do not produce generic recommendations without connecting them to the actual project.
14. Do not declare the audit complete based on a superficial scan.
15. Do not create AUDIT_REPORT.md before completing the inspection and verification process.
16. Do not modify any existing documentation during this task.

The only file you are authorized to create or modify is the new AUDIT_REPORT.md at the project root.

If an issue is found, document it. Do not fix it.

If everything is satisfactory, explain WHY it is satisfactory and provide supporting evidence.

If something cannot be verified, clearly mark it NOT VERIFIED rather than assuming it is correct.

---

# FINAL COMPLETION MESSAGE

When the audit is complete, provide a concise but informative summary containing:

1. Total files inspected.
2. Backend files inspected.
3. Frontend files inspected.
4. Database objects/tables inspected.
5. API endpoints inspected.
6. Tests executed and their results.
7. Build and lint results.
8. Security checks performed.
9. Total findings by severity.
10. Overall architecture assessment.
11. Database design assessment.
12. Frontend and backend assessment.
13. Production readiness verdict.
14. Areas that could not be verified.
15. Location of AUDIT_REPORT.md.

Also answer these questions explicitly:

- Is the backend architecture technically sound?
- Is the frontend architecture technically sound?
- Is the folder structure appropriate?
- Is the database design properly structured?
- Are frontend/backend/database integrations consistent?
- Are there any significant security concerns?
- Can this application reasonably be maintained and scaled?
- Would an independent senior engineering team identify significant weaknesses?

**FINAL OBJECTIVE:**

Produce an honest, comprehensive, technically defensible audit that can withstand scrutiny from an experienced rival software engineering team.

Do not optimize for a positive report.

Optimize for technical correctness, transparency, evidence, and engineering quality.