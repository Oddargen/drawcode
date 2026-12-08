# DrawCode is a static site: index.html, src/ and vendor/.
# There is no build step and no Node runtime, so the image is nginx plus files.
FROM nginx:alpine

LABEL org.opencontainers.image.title="DrawCode" \
      org.opencontainers.image.description="Offline-first visual website builder, served as static files" \
      org.opencontainers.image.source="https://github.com/gggff123/drawcode" \
      org.opencontainers.image.licenses="MIT"

COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY . /usr/share/nginx/html/

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s \
  CMD wget -q -O /dev/null http://127.0.0.1/index.html || exit 1
