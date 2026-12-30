FROM nginxinc/nginx-unprivileged:stable-alpine AS package
WORKDIR /src
COPY . .
RUN sh tools/package-site.sh /tmp/site

FROM nginxinc/nginx-unprivileged:stable-alpine
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=package /tmp/site/ /srv/site/
EXPOSE 8080
