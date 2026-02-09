@ECHO OFF

pushd . && (

minikube start --driver=docker --cpus=4  --memory=6g
  ) && (

start minikube dashboard 

 ) && (

popd )
