-- REST-only BatiPilot: no GraphQL references in app/index; zero GraphQL requests in available 24h edge log window; DROP RESTRICT tested in rollback.
drop extension if exists pg_graphql;
