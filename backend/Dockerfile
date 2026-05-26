FROM python:3.11-slim

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    gcc libpq-dev libc6-dev && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# fabric-sdk-py 1.0.0 pins requests==2.20.0 transitively, which forces idna<2.8
# and breaks httpx/anyio. Install it without deps and add its real runtime deps
# at compatible versions. pysha3 fails to build on Python 3.11 (missing
# pystrhex.h); safe-pysha3 is a maintained fork that exposes the same `sha3`
# module API and compiles fine.
RUN pip install --no-cache-dir --no-deps fabric-sdk-py==1.0.0 \
 && pip install --no-cache-dir \
        requests \
        protobuf \
        six \
        rx \
        pycryptodome \
        pycryptodomex \
        safe-pysha3 \
        aiogrpc \
        hkdf \
        lark-parser \
        couchdb \
        pyyaml

COPY . .

EXPOSE 8000
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
