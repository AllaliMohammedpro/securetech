FROM alpine:3.24
RUN apk upgrade --no-cache
RUN apk add --no-cache nginx
COPY nginx.conf /etc/nginx/http.d/default.conf
COPY dist/ /var/lib/nginx/html/
RUN chown -R nginx:nginx /var/lib/nginx /var/log/nginx /var/lib/nginx/tmp
USER nginx
EXPOSE 8080
CMD ["nginx", "-g", "daemon off;"]
