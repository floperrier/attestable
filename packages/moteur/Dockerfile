# Le moteur tel qu'il tourne dans le job Cloud Run (ADR-0005) : le même code que
# la CLI, avec un vrai Chromium local. L'image de Playwright est la seule qui
# épingle ensemble la version du pilote et celle du navigateur — les faire
# diverger, c'est relever avec un navigateur que le moteur ne pilote pas tout à
# fait.
FROM mcr.microsoft.com/playwright:v1.62.1-noble

WORKDIR /app
ENV NODE_ENV=production

# Le moteur seul. L'application web et la vitrine n'ont rien à faire dans une
# image dont le seul travail est de produire un relevé.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/moteur/package.json ./packages/moteur/
# --ignore-scripts : le `prepare` de la racine installe les hooks de pre-commit,
# et husky est une devDependency qu'un install de production n'a pas. Playwright
# n'a rien à télécharger non plus, l'image portant déjà son navigateur.
RUN corepack enable && \
    pnpm install --prod --frozen-lockfile --ignore-scripts --filter @attestable/moteur

COPY packages/moteur/src ./packages/moteur/src

# Un processus, un relevé, puis il sort : c'est le contrat du job, et c'est ce
# que Cloud Run attend d'une tâche. Le TypeScript est exécuté tel quel, Node
# retirant les types depuis 22.18.
CMD ["node", "packages/moteur/src/job.ts"]
