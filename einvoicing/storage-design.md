# Stockage et cycle de vie — proposition de schéma
`schema-proposal.sql` est une proposition additive non appliquée. Elle ne modifie pas les tables actuelles.
Le schéma privé doit rester hors Data API. Les utilisateurs n'y ont aucun droit. Les références aux secrets et fichiers ne sont pas des secrets en clair. Le stockage chiffré, les procédures transactionnelles et le backend autorisé restent à implémenter.
Avant migration : tester RLS et rôles, intégrité multi-tenant, concurrence, réconciliation des délais dépassés, conservation légale et suppression de comptes. Le service_role est privilégié : ne jamais l'exposer au navigateur. Les statuts techniques ne sont pas les statuts réglementaires.
