# 문서를 PDF로: LibreOffice만 든 따로 된 컨테이너예요. 바깥 인터넷과 끊긴 네트워크에서 돌아요.
# Apple silicon(arm64)과 인텔(amd64) 모두 Debian 공식 패키지로 지어요. 오래 걸려도 한 번만 지으면 돼요.
FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends \
      python3 libreoffice-writer libreoffice-calc libreoffice-impress \
      fonts-nanum fonts-noto-cjk fonts-dejavu-core fonts-liberation2 \
  && rm -rf /var/lib/apt/lists/* /usr/share/doc /usr/share/man
COPY server/converter/fonts.conf /etc/fonts/local.conf
COPY server/converter/convert_server.py /app/convert_server.py
COPY server/converter/profile /app/profile
RUN fc-cache -f >/dev/null && chmod -R a+rX /app
# 권한 없는 사용자로 돌아요. 쓰기는 /tmp(메모리 디스크)만 돼요.
USER 65534:65534
ENV HOME=/tmp
WORKDIR /tmp
EXPOSE 8790
CMD ["python3", "/app/convert_server.py"]
