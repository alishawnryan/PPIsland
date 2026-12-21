FROM node:22-alpine
WORKDIR /app
COPY --chown=node:node relay.cjs mobile.html test.cjs ./
ENV HOST=0.0.0.0 PORT=8787 PP_DATA=/tmp/pp-island
USER node
EXPOSE 8787
CMD ["node","relay.cjs"]
