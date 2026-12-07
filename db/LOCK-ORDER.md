# One lock order (P003 Q, ED03 p031)

Every transaction that locks more than one of these takes them in this order, and never the reverse:

1. **class**
2. **batch**
3. **enrolment**
4. **order**

So two requests cannot deadlock on them. `node db/lint.mjs lock-order <files>` reads `lock table`, `select … for update` and
`for no key update` statements in each file, maps the table names to these four (by name: `classes`, `batches`,
`enrolments`, `orders`, singular or plural) and fails when a file takes a later one before an earlier one. It cannot follow
locks across functions; reviews still check that. Within one table, lock rows in primary-key order (`order by id`).
