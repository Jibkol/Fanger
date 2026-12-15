import {isOwnerPath} from './ownerRoutes.js';
export function screenForPath(path,hasProfile=false){
 if(isOwnerPath(path))return 'owner';
 if(path==='/dashboard')return hasProfile?'dashboard':'home';
 if(path==='/profile')return hasProfile?'profile':'onboard';
 if(path==='/'&&hasProfile)return 'dashboard';
 if(path==='/trust')return 'trust';
 if(path==='/fixtures')return 'fixtures';
 if(path==='/group-chat')return 'group';
 if(path==='/chat')return hasProfile?'chat':'onboard';
 return 'home';
}
